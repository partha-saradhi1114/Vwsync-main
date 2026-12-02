import mongoose from "mongoose";

const documentEntrySchema = new mongoose.Schema({
  fieldKey: { type: String, required: true }, // e.g. "resume", "pan_card"
  label: { type: String, required: true },     // e.g. "PAN Card"
  fileUrl: { type: String, default: null },
  cloudinaryPublicId: { type: String, default: null },
  uploadedAt: { type: Date, default: null },
  adminVerified: { type: Boolean, default: false },
  adminVerifiedAt: { type: Date, default: null },
});

const documentVerificationSchema = new mongoose.Schema(
  {
    // Candidate info (pre-filled from invitation)
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String },
    fullName: { type: String },
    role: { type: String },
    department: { type: String },
    employmentType: { type: String },

    // Company
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
    },

    // Invitation meta
    invitedBy: { type: mongoose.Schema.Types.ObjectId },
    invitedAt: { type: Date, default: Date.now },
    token: { type: String }, // unique link token

    // Status
    status: {
      type: String,
      enum: ["pending", "submitted", "verified"],
      default: "pending",
    },
    submittedAt: { type: Date },

    // All document slots
    documents: [documentEntrySchema],

    // Admin notes
    adminNotes: { type: String, default: "" },
  },
  { timestamps: true }
);

documentVerificationSchema.index({ email: 1 });
documentVerificationSchema.index({ company: 1 });
documentVerificationSchema.index({ token: 1 }, { unique: true });

const DocumentVerification = mongoose.model("DocumentVerification", documentVerificationSchema);

const STATUS_PRIORITY = { verified: 3, submitted: 2, pending: 1 };

const countUploadedDocs = (rec) =>
  Array.isArray(rec?.documents) ? rec.documents.filter((d) => Boolean(d?.fileUrl)).length : 0;

const getRecordActivityTime = (rec) => {
  const ts = rec?.submittedAt || rec?.updatedAt || rec?.invitedAt || rec?.createdAt;
  const ms = ts ? new Date(ts).getTime() : 0;
  return Number.isNaN(ms) ? 0 : ms;
};

export const compareVerificationPriority = (a, b) => {
  const statusDiff = (STATUS_PRIORITY[b?.status] || 0) - (STATUS_PRIORITY[a?.status] || 0);
  if (statusDiff !== 0) return statusDiff;
  const docsDiff = countUploadedDocs(b) - countUploadedDocs(a);
  if (docsDiff !== 0) return docsDiff;
  return getRecordActivityTime(b) - getRecordActivityTime(a);
};

export const deduplicateVerificationList = (records = []) => {
  const byKey = new Map();
  for (const rec of records) {
    if (!rec) continue;
    const companyKey = (rec.company?._id ?? rec.company ?? "").toString();
    const emailKey = typeof rec.email === "string" ? rec.email.trim().toLowerCase() : "";
    const key = emailKey ? `${companyKey}::${emailKey}` : (rec._id?.toString() || Math.random().toString());
    const existing = byKey.get(key);
    if (!existing || compareVerificationPriority(rec, existing) < 0) {
      byKey.set(key, rec);
    }
  }
  return Array.from(byKey.values());
};

let integrityPromise = null;
let integrityCompleted = false;

/**
 * Safely merges & removes any duplicate (email, company) records preserving uploaded documents,
 * then ensures a unique compound index on { email: 1, company: 1 }.
 */
export const ensureDocumentVerificationIntegrity = async () => {
  if (integrityCompleted) return;
  if (mongoose.connection.readyState !== 1) return;
  if (integrityPromise) return integrityPromise;

  integrityPromise = (async () => {
    try {
      const duplicateGroups = await DocumentVerification.aggregate([
        {
          $group: {
            _id: {
              company: "$company",
              email: { $toLower: { $trim: { input: { $ifNull: ["$email", ""] } } } },
            },
            ids: { $push: "$_id" },
            count: { $sum: 1 },
          },
        },
        { $match: { count: { $gt: 1 } } },
      ]);

      let removedCount = 0;
      for (const grp of duplicateGroups) {
        if (!grp._id?.email || !Array.isArray(grp.ids) || grp.ids.length < 2) continue;
        const docs = await DocumentVerification.find({ _id: { $in: grp.ids } });
        if (docs.length < 2) continue;

        docs.sort(compareVerificationPriority);
        const winner = docs[0];
        const losers = docs.slice(1);
        let winnerModified = false;

        if (winner.email && winner.email !== winner.email.trim().toLowerCase()) {
          winner.email = winner.email.trim().toLowerCase();
          winnerModified = true;
        }

        if (!Array.isArray(winner.documents)) {
          winner.documents = [];
          winnerModified = true;
        }

        for (const loser of losers) {
          if (Array.isArray(loser.documents)) {
            for (const loserDoc of loser.documents) {
              if (!loserDoc?.fileUrl) continue;
              const existingIdx = winner.documents.findIndex(
                (wDoc) => wDoc.fieldKey === loserDoc.fieldKey
              );
              if (existingIdx >= 0) {
                if (!winner.documents[existingIdx].fileUrl) {
                  winner.documents[existingIdx].fileUrl = loserDoc.fileUrl;
                  winner.documents[existingIdx].cloudinaryPublicId = loserDoc.cloudinaryPublicId || null;
                  winner.documents[existingIdx].uploadedAt = loserDoc.uploadedAt || new Date();
                  winner.documents[existingIdx].adminVerified = Boolean(loserDoc.adminVerified);
                  winner.documents[existingIdx].adminVerifiedAt = loserDoc.adminVerifiedAt || null;
                  winnerModified = true;
                }
              } else {
                winner.documents.push({
                  fieldKey: loserDoc.fieldKey,
                  label: loserDoc.label,
                  fileUrl: loserDoc.fileUrl,
                  cloudinaryPublicId: loserDoc.cloudinaryPublicId || null,
                  uploadedAt: loserDoc.uploadedAt || new Date(),
                  adminVerified: Boolean(loserDoc.adminVerified),
                  adminVerifiedAt: loserDoc.adminVerifiedAt || null,
                });
                winnerModified = true;
              }
            }
          }

          if (!winner.adminNotes && loser.adminNotes) {
            winner.adminNotes = loser.adminNotes;
            winnerModified = true;
          }
        }

        if (winnerModified) {
          await winner.save();
        }

        const loserIds = losers.map((l) => l._id);
        const delRes = await DocumentVerification.deleteMany({ _id: { $in: loserIds } });
        removedCount += delRes.deletedCount || 0;
      }

      if (removedCount > 0) {
        console.log(`🧹 Cleaned ${removedCount} duplicate DocumentVerification record(s)`);
      }

      const indexes = await DocumentVerification.collection.indexes();
      const hasUniqueCompound = indexes.some(
        (idx) => idx.unique && idx.key && idx.key.email === 1 && idx.key.company === 1
      );
      if (!hasUniqueCompound) {
        await DocumentVerification.collection.createIndex(
          { email: 1, company: 1 },
          { unique: true, background: true, name: "email_1_company_1_unique" }
        );
        console.log("✅ Ensured unique { email, company } index on DocumentVerification");
      }

      integrityCompleted = true;
    } catch (err) {
      integrityPromise = null;
      throw err;
    }
  })();

  return integrityPromise;
};

export default DocumentVerification;
