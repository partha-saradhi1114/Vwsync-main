import React, { useState, useEffect } from "react";
import { acquireSharedSocket } from "../utils/socketClient";
// import { AuthContext } from "../context/AuthContext";
import {
  FaClock,
  FaUserTie,
  FaSave,
  FaSearch,
  FaEdit,
  FaTrash,
  FaCheckCircle,
  FaTimesCircle,
  FaUsers,
  FaTag,
  FaInfoCircle,
  FaLayerGroup,
  FaPlus,
  FaTimes,
  FaCheck,
  FaExclamationCircle,
  FaUsersCog
} from "react-icons/fa";
import api, {
  getEmployees,
  getAllShifts,
  createOrUpdateShift,
  deleteShift,
  bulkCreateShifts,
  // ✅ Imported Notice APIs for Group Persistence
  getAllNoticesForAdmin,
  addNotice,
  updateNotice
} from "../api";
import { deriveShiftStartEndFromDailyTimings } from "../utils/attendanceDateUtils";

const DepartmentSettings = () => {
  // const { user } = useContext(AuthContext);

  const [employees, setEmployees] = useState([]);
  const [administrationUsers, setAdministrationUsers] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [viewMode, setViewMode] = useState("individual"); // "individual" | "bulk"
  const [candidateType, setCandidateType] = useState("employees"); // "employees" | "administration"
  const currentUser = (() => {
    try {
      const raw = sessionStorage.getItem("hrmsUser");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();
  const isAdmin = currentUser?.role === "admin" || currentUser?.role === "support-admin";

  // -------------------------------------------------------------------------
  // ✅ GROUP MANAGEMENT STATE (Server Synced)
  // -------------------------------------------------------------------------
  const [groups, setGroups] = useState([]);
  const [groupConfigId, setGroupConfigId] = useState(null);
  const [selectedGroupId, setSelectedGroupId] = useState("all");
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);

  // Group Form State
  const [groupForm, setGroupForm] = useState({ name: "", members: [] });
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [groupSearchTerm, setGroupSearchTerm] = useState("");
  const [viewUnassigned, setViewUnassigned] = useState(false);

  // ---------------- Time Conversion Utils ----------------
  const decimalToHHMMSS = (decimalHours) => {
    if (!decimalHours || isNaN(decimalHours)) return "00:00:00";
    const hrs = Math.floor(decimalHours);
    const mins = Math.floor((decimalHours - hrs) * 60);
    const secs = Math.floor((((decimalHours - hrs) * 60) - mins) * 60);
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const HHMMSSToDecimal = (timeString) => {
    if (!timeString) return 0;
    const parts = timeString.split(":");
    const h = parseInt(parts[0] || 0, 10);
    const m = parseInt(parts[1] || 0, 10);
    const s = parseInt(parts[2] || 0, 10);
    return h + (m / 60) + (s / 3600);
  };

  const minutesToHHMMSS = (minutes) => {
    if (!minutes || isNaN(minutes)) return "00:00:00";
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:00`;
  };

  const HHMMSSToMinutes = (timeString) => {
    if (!timeString) return 0;
    const parts = timeString.split(":");
    const h = parseInt(parts[0] || 0, 10);
    const m = parseInt(parts[1] || 0, 10);
    return (h * 60) + m;
  };

  // Default Form State 
  const defaultDaily = [
    { day: 0, startTime: "09:30:00", endTime: "18:30:00" },
    { day: 1, startTime: "09:30:00", endTime: "18:30:00" },
    { day: 2, startTime: "09:30:00", endTime: "18:30:00" },
    { day: 3, startTime: "09:30:00", endTime: "18:30:00" },
    { day: 4, startTime: "09:30:00", endTime: "18:30:00" },
    { day: 5, startTime: "09:30:00", endTime: "18:30:00" },
    { day: 6, startTime: "09:30:00", endTime: "18:30:00" }
  ];

  const defaultShift = {
    shiftStartTime: "09:30:00",
    shiftEndTime: "18:30:00",
    lateGracePeriod: 15,
    fullDayHours: 9, // legacy
    halfDayHours: 4.5, // legacy
    autoExtendShift: true,
    weeklyOffDays: [0, 6], // default sat/sun in mockup
    dailyTimings: JSON.parse(JSON.stringify(defaultDaily)),
  };

  const [shiftForm, setShiftForm] = useState(defaultShift);
  const [bulkShiftForm, setBulkShiftForm] = useState(defaultShift);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState([]);

  // ---------------- Fetch Data & Real-Time Sync ----------------
  useEffect(() => {
    fetchData();

    const handleRealtimeSync = () => {
      fetchData();
    };

    window.addEventListener("hrmsShiftUpdated", handleRealtimeSync);
    window.addEventListener("adminActionExecuted", handleRealtimeSync);

    const SOCKET_URL = import.meta.env.VITE_BACKEND_URL;
    const { socket: s, release } = acquireSharedSocket(SOCKET_URL, {
      transports: ["websocket", "polling"],
    });
    s.on("hrmsShiftUpdated", handleRealtimeSync);
    s.on("shift:updated", handleRealtimeSync);

    return () => {
      window.removeEventListener("hrmsShiftUpdated", handleRealtimeSync);
      window.removeEventListener("adminActionExecuted", handleRealtimeSync);
      s.off("hrmsShiftUpdated", handleRealtimeSync);
      s.off("shift:updated", handleRealtimeSync);
      release();
    };
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [employeesData, shiftsData, noticesData, administrationData] = await Promise.all([
        getEmployees(),
        getAllShifts(),
        getAllNoticesForAdmin(), // Fetch notices to get groups
        isAdmin ? api.get("/api/admin/support-admins") : Promise.resolve({ data: [] }),
      ]);

      const empList = Array.isArray(employeesData) ? employeesData : (employeesData?.data || []);
      const shiftList = Array.isArray(shiftsData) ? shiftsData : (shiftsData?.data || []);
      const adminList = Array.isArray(administrationData?.data)
        ? administrationData.data
        : (administrationData?.data?.data || []);

      // ✅ FILTER ONLY ACTIVE EMPLOYEES (isActive === true)
      const activeEmployees = empList.filter(emp => emp.isActive === true);
      const activeAdministrationUsers = adminList
        .filter(admin => admin.loginEnabled !== false)
        .map(admin => ({
          ...admin,
          employeeId: admin._id,
          displayId: admin.supportAdminId || admin._id,
          displayRole: admin.positionName || "Administration",
        }));

      setEmployees(activeEmployees);
      setAdministrationUsers(activeAdministrationUsers);
      setShifts(shiftList);

      // ✅ EXTRACT GROUPS
      if (Array.isArray(noticesData)) {
        const configNotice = noticesData.find(n => n.title === "__SYSTEM_GROUPS_CONFIG__");
        if (configNotice) {
          setGroupConfigId(configNotice._id);
          try {
            const parsedGroups = JSON.parse(configNotice.description);
            if (Array.isArray(parsedGroups)) setGroups(parsedGroups);
          } catch (e) { console.error("Error parsing groups", e); }
        }
      }

    } catch (error) {
      console.error("Fetch error:", error);
      showMessage("error", "Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  // ---------------- Group Logic (Server Sync) ----------------
  const saveGroupsToBackend = async (updatedGroups) => {
    try {
      const payload = {
        title: "__SYSTEM_GROUPS_CONFIG__",
        description: JSON.stringify(updatedGroups),
        recipients: []
      };
      if (groupConfigId) {
        await updateNotice(groupConfigId, payload);
      } else {
        const res = await addNotice(payload);
        // If created new, update config ID if response returns it, or re-fetch
        if (res && res._id) setGroupConfigId(res._id);
      }
      setGroups(updatedGroups);
    } catch (error) {
      console.error("Failed to save groups", error);
      showMessage("error", "Could not save groups to server");
    }
  };

  const handleSaveGroup = async () => {
    if (!groupForm.name.trim()) { showMessage("error", "Group name required"); return; }
    if (groupForm.members.length === 0) { showMessage("error", "Select members"); return; }

    let updatedGroups;
    if (editingGroupId) {
      updatedGroups = groups.map(g =>
        g.id === editingGroupId ? { ...g, name: groupForm.name, members: groupForm.members } : g
      );
    } else {
      const newGroup = {
        id: Date.now().toString(),
        name: groupForm.name,
        members: groupForm.members
      };
      updatedGroups = [...groups, newGroup];
    }
    await saveGroupsToBackend(updatedGroups);
    resetGroupForm();
    showMessage("success", "Group saved successfully");
  };

  const handleEditGroup = (group) => {
    setEditingGroupId(group.id);
    setGroupForm({ name: group.name, members: group.members });
    setViewUnassigned(false);
  };

  const handleDeleteGroup = (groupId) => {
    if (window.confirm("Delete this group?")) {
      const updatedGroups = groups.filter(g => g.id !== groupId);
      saveGroupsToBackend(updatedGroups);
      if (editingGroupId === groupId) resetGroupForm();
      if (selectedGroupId === groupId) setSelectedGroupId("all");
    }
  };

  const resetGroupForm = () => {
    setGroupForm({ name: "", members: [] });
    setEditingGroupId(null);
    setGroupSearchTerm("");
    setViewUnassigned(false);
  };

  const toggleGroupMemberSelection = (employeeId) => {
    setGroupForm(prev => {
      const isSelected = prev.members.includes(employeeId);
      if (isSelected) {
        return { ...prev, members: prev.members.filter(id => id !== employeeId) };
      } else {
        return { ...prev, members: [...prev.members, employeeId] };
      }
    });
  };

  const getUnassignedEmployees = () => {
    const assignedIds = new Set();
    
    // Add members of all groups EXCEPT the one currently being edited
    groups.forEach(g => {
      if (g.id !== editingGroupId && Array.isArray(g.members)) {
        g.members.forEach(m => assignedIds.add(String(m)));
      }
    });

    // Add the members currently selected/checked in the form draft
    if (Array.isArray(groupForm.members)) {
      groupForm.members.forEach(m => assignedIds.add(String(m)));
    }

    // Match against employee._id because groups store _id
    return employees.filter(e => !assignedIds.has(String(e._id)));
  };

  // ---------------- Helpers ----------------
  const showMessage = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => setMessage({ type: "", text: "" }), 5000);
  };

  const handleCandidateTypeChange = (type) => {
    setCandidateType(type);
    setSelectedEmployee(null);
    setSelectedEmployeeIds([]);
    setSelectedGroupId("all");
    setSearchTerm("");
  };

  const handleEmployeeSelect = (employee) => {
    setSelectedEmployee(employee);

    const existingShift = shifts.find(
      (s) => s.employeeId === employee.employeeId
    );

    if (existingShift) {
      let parsedDaily = [];
      if (existingShift.dailyTimings && existingShift.dailyTimings.length > 0) {
        parsedDaily = JSON.parse(JSON.stringify(existingShift.dailyTimings));
      } else {
        // Fallback for legacy shifts
        parsedDaily = defaultDaily.map(d => ({
          ...d,
          startTime: existingShift.shiftStartTime || "09:30:00",
          endTime: existingShift.shiftEndTime || "18:30:00"
        }));
      }

      setShiftForm({
        shiftStartTime: existingShift.shiftStartTime || "09:30:00",
        shiftEndTime: existingShift.shiftEndTime || "18:30:00",
        lateGracePeriod: existingShift.lateGracePeriod ?? 15,
        fullDayHours: existingShift.fullDayHours || 9,
        halfDayHours: existingShift.halfDayHours || 4.5,
        autoExtendShift: existingShift.autoExtendShift ?? true,
        weeklyOffDays: existingShift.weeklyOffDays || [0],
        dailyTimings: parsedDaily,
      });
    } else {
      setShiftForm(JSON.parse(JSON.stringify(defaultShift)));
    }
  };





  const handleWeeklyOffToggle = (day, isBulk = false) => {
    const setter = isBulk ? setBulkShiftForm : setShiftForm;
    setter((prev) => {
      const current = prev.weeklyOffDays || [];
      if (current.includes(day)) {
        return { ...prev, weeklyOffDays: current.filter((d) => d !== day) };
      } else {
        return { ...prev, weeklyOffDays: [...current, day] };
      }
    });
  };

  const handleBulkEmployeeToggle = (employeeId) => {
    setSelectedEmployeeIds((prev) => {
      if (prev.includes(employeeId)) {
        return prev.filter((id) => id !== employeeId);
      } else {
        return [...prev, employeeId];
      }
    });
  };

  const handleSelectAllEmployees = () => {
    if (selectedEmployeeIds.length === filteredEmployees.length) {
      setSelectedEmployeeIds([]);
    } else {
      setSelectedEmployeeIds(filteredEmployees.map((emp) => emp.employeeId));
    }
  };

  // ---------------- Save Logic ----------------
  const handleSaveShift = async (e) => {
    e.preventDefault();
    if (!selectedEmployee) {
      showMessage("error", `Please select a ${candidateSingularLabel} first`);
      return;
    }
    setSaving(true);
    try {
      const syncedTimes = deriveShiftStartEndFromDailyTimings(
        shiftForm.dailyTimings,
        shiftForm.weeklyOffDays,
        shiftForm.shiftStartTime,
        shiftForm.shiftEndTime
      );
      const payload = {
        employeeId: selectedEmployee.employeeId,
        shiftStartTime: syncedTimes.shiftStartTime,
        shiftEndTime: syncedTimes.shiftEndTime,
        lateGracePeriod: typeof shiftForm.lateGracePeriod === "string" ? HHMMSSToMinutes(shiftForm.lateGracePeriod) : Number(shiftForm.lateGracePeriod),
        fullDayHours: Number(shiftForm.fullDayHours),
        halfDayHours: Number(shiftForm.halfDayHours),
        autoExtendShift: shiftForm.autoExtendShift,
        weeklyOffDays: shiftForm.weeklyOffDays,
        dailyTimings: shiftForm.dailyTimings,
      };
      await createOrUpdateShift(payload);
      showMessage("success", `Shift saved for ${selectedEmployee.name}`);
      await fetchData();
    } catch (error) {
      console.error("Save shift error:", error);
      showMessage("error", error.response?.data?.message || "Failed to save shift");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkSaveShift = async (e) => {
    e.preventDefault();
    if (selectedEmployeeIds.length === 0) {
      showMessage("error", `Please select at least one ${candidateSingularLabel}`);
      return;
    }
    setSaving(true);
    try {
      const syncedBulkTimes = deriveShiftStartEndFromDailyTimings(
        bulkShiftForm.dailyTimings,
        bulkShiftForm.weeklyOffDays,
        bulkShiftForm.shiftStartTime,
        bulkShiftForm.shiftEndTime
      );
      const shiftData = {
        shiftStartTime: syncedBulkTimes.shiftStartTime,
        shiftEndTime: syncedBulkTimes.shiftEndTime,
        lateGracePeriod: typeof bulkShiftForm.lateGracePeriod === "string" ? HHMMSSToMinutes(bulkShiftForm.lateGracePeriod) : Number(bulkShiftForm.lateGracePeriod),
        fullDayHours: Number(bulkShiftForm.fullDayHours),
        halfDayHours: Number(bulkShiftForm.halfDayHours),
        autoExtendShift: bulkShiftForm.autoExtendShift,
        weeklyOffDays: bulkShiftForm.weeklyOffDays,
        dailyTimings: bulkShiftForm.dailyTimings,
      };
      await bulkCreateShifts(selectedEmployeeIds, shiftData);
      showMessage("success", `Updated ${selectedEmployeeIds.length} ${candidateLabel}`);
      setSelectedEmployeeIds([]);
      await fetchData();
    } catch (error) {
      console.error("Bulk save error:", error);
      showMessage("error", error.response?.data?.message || "Failed to save shifts");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteShift = async (employeeId) => {
    if (!window.confirm("Reset shift to default?")) return;
    try {
      await deleteShift(employeeId);
      showMessage("success", "Shift reset successfully");
      await fetchData();
      if (selectedEmployee?.employeeId === employeeId) {
        setShiftForm(defaultShift);
      }
    } catch {
      showMessage("error", "Failed to delete shift");
    }
  };

  // ---------------- Filtering ----------------
  const activeCandidates = candidateType === "administration" ? administrationUsers : employees;
  const candidateLabel = candidateType === "administration" ? "administration users" : "employees";
  const candidateSingularLabel = candidateType === "administration" ? "administration user" : "employee";

  const baseFilteredEmployees = activeCandidates.filter((emp) => {
    const q = searchTerm.toLowerCase();
    return (
      emp.name?.toLowerCase().includes(q) ||
      emp.employeeId?.toLowerCase().includes(q) ||
      emp.displayId?.toLowerCase().includes(q) ||
      emp.displayRole?.toLowerCase().includes(q) ||
      emp.email?.toLowerCase().includes(q)
    );
  });

  // ✅ Updated Filter Logic using Groups
  const filteredEmployees = baseFilteredEmployees.filter((emp) => {
    if (candidateType === "administration") return true;
    if (selectedGroupId === "all") return true;
    if (selectedGroupId === "unassigned") {
      // Check if employee._id is NOT in any group
      const allGroupMembers = new Set(groups.flatMap(g => g.members));
      return !allGroupMembers.has(String(emp._id));
    }
    const group = groups.find(g => g.id === selectedGroupId);
    // Check if employee._id is in the selected group
    return group ? group.members.includes(String(emp._id)) : false;
  });



  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto font-sans">
      {/* HEADER */}
      <div className="mb-6 bg-white p-4 rounded-2xl flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold text-gray-900 flex items-center gap-3">
            <span className="p-2 bg-blue-100 rounded-lg text-blue-600"><FaClock /></span>
            Shift Management
          </h1>
          <div className="flex items-center gap-2 mt-1">
            <p className="text-gray-600 text-sm">Configure timings in Indian Standard Time (IST)</p>
            <span className="bg-orange-100 text-orange-800 text-[10px] px-2 py-0.5 rounded-full font-bold border border-orange-200">
              🇮🇳 IST Active
            </span>
          </div>
        </div>

        <div className="flex bg-gray-100 p-1 rounded-lg">
          <button onClick={() => setViewMode("individual")} className={`px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-2 ${viewMode === "individual" ? "bg-white shadow text-blue-700" : "text-gray-600"}`}><FaUserTie /> Individual</button>
          <button onClick={() => setViewMode("bulk")} className={`px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-2 ${viewMode === "bulk" ? "bg-white shadow text-blue-700" : "text-gray-600"}`}><FaUsers /> Bulk</button>
        </div>
      </div>

      {isAdmin && (
        <div className="mb-6 flex justify-center">
          <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
            <button
              type="button"
              onClick={() => handleCandidateTypeChange("employees")}
              className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all ${candidateType === "employees"
                ? "bg-blue-600 text-white shadow-md shadow-blue-100"
                : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <FaUsers /> Employees
            </button>
            <button
              type="button"
              onClick={() => handleCandidateTypeChange("administration")}
              className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-all ${candidateType === "administration"
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-100"
                : "text-slate-600 hover:bg-slate-50"
                }`}
            >
              <FaUsersCog /> Administration
            </button>
          </div>
        </div>
      )}

      {/* ALERTS */}
      {message.text && (
        <div className={`mb-4 p-3 rounded-lg flex items-center gap-2 ${message.type === "success" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}`}>
          {message.type === "success" ? <FaCheckCircle /> : <FaTimesCircle />}
          <span className="text-sm font-medium">{message.text}</span>
        </div>
      )}

      {/* ✅ GROUP FILTER (Replaces Category Filter) */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-gray-800 text-sm flex gap-2 items-center"><FaLayerGroup className="text-blue-500" /> Filter by Group</h3>
          <button onClick={() => setIsGroupModalOpen(true)} className="flex items-center gap-2 text-xs bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700"><FaUsersCog /> Manage Groups</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setSelectedGroupId("all")} className={`px-3 py-1 rounded-full text-xs font-semibold border ${selectedGroupId === "all" ? "bg-blue-600 text-white" : "bg-white text-gray-600"}`}>All</button>
          <button onClick={() => setSelectedGroupId("unassigned")} className={`px-3 py-1 rounded-full text-xs font-semibold border ${selectedGroupId === "unassigned" ? "bg-blue-600 text-white" : "bg-white text-gray-600"}`}>Unassigned</button>
          {groups.map((group) => (
            <button
              key={group.id}
              onClick={() => setSelectedGroupId(group.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${selectedGroupId === group.id ? "bg-indigo-600 text-white" : "bg-white text-gray-600"}`}
            >
              {group.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: EMPLOYEE LIST */}
        <div className="lg:col-span-5 relative min-h-[600px]">
          <div className="absolute inset-0 flex flex-col bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="p-4 border-b border-gray-100">
              <div className="relative">
                <FaSearch className="absolute left-3 top-3 text-gray-400" />
                <input type="text" placeholder={`Search ${candidateLabel}...`} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500" />
              </div>
              <div className="flex justify-between items-center mt-2">
                <p className="text-xs text-gray-500">Showing {filteredEmployees.length} {candidateLabel}</p>
                {viewMode === "bulk" && (
                  <button onClick={handleSelectAllEmployees} className="text-xs text-blue-600 font-bold hover:underline">
                    {selectedEmployeeIds.length === filteredEmployees.length && filteredEmployees.length > 0 ? "Deselect All" : "Select All"}
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-y-auto flex-1 p-2 space-y-2">
              {filteredEmployees.map((emp) => (
                <div
                  key={emp.employeeId}
                  onClick={() => viewMode === "bulk" ? handleBulkEmployeeToggle(emp.employeeId) : handleEmployeeSelect(emp)}
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${(viewMode === "individual" && selectedEmployee?.employeeId === emp.employeeId) || (viewMode === "bulk" && selectedEmployeeIds.includes(emp.employeeId))
                    ? "bg-blue-50 border-blue-500"
                    : "bg-white border-gray-100 hover:bg-gray-50"
                    }`}
                >
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-3">
                      {viewMode === "bulk" && <input type="checkbox" checked={selectedEmployeeIds.includes(emp.employeeId)} readOnly className="w-4 h-4 text-blue-600 rounded" />}
                      <div>
                        <p className="font-semibold text-gray-800 text-sm">{emp.name}</p>
                        <p className="text-xs text-gray-500">{emp.displayId || emp.employeeId} {emp.displayRole ? `• ${emp.displayRole}` : ""}</p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {filteredEmployees.length === 0 && <div className="text-center text-gray-400 text-sm mt-10">No {candidateLabel} found.</div>}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: FORM */}
        <div className="lg:col-span-7 bg-white rounded-xl shadow-sm border border-slate-100 p-6">
          {viewMode === "individual" && !selectedEmployee ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400">
              <FaUserTie className="text-5xl mb-3 opacity-20" />
              <p>Select a {candidateSingularLabel} to configure shift</p>
            </div>
          ) : (
            <form onSubmit={viewMode === "bulk" ? handleBulkSaveShift : handleSaveShift} className="h-full flex flex-col">
              <div className="mb-6 flex justify-between items-start border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-xl font-bold text-gray-800">{viewMode === "bulk" ? "Bulk Shift Update (IST)" : "Edit Shift (IST)"}</h2>
                  <p className="text-sm text-gray-600">
                    {viewMode === "bulk" 
                      ? <>Applying to <span className="font-bold text-blue-600">{selectedEmployeeIds.length}</span> {candidateLabel}</> 
                      : <>For <span className="font-semibold text-blue-600">{selectedEmployee.name}</span> ({selectedEmployee.displayId || selectedEmployee.employeeId})</>}
                  </p>
                </div>
                <button type="button" onClick={() => setIsGroupModalOpen(true)} className="flex items-center gap-2 text-xs bg-blue-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-blue-700 shadow-sm"><FaUsersCog /> Manage Groups</button>
              </div>

              {/* WEEKLY OFFS & WORKING HOURS */}
              <div className="mb-8 border border-slate-200 rounded-2xl overflow-hidden shadow-sm bg-white">
                <div className="bg-slate-50/50 px-6 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-extrabold text-blue-800 uppercase tracking-widest">Weekly Offs & Working Hours</h3>
                </div>
                
                <div className="p-6">
                  {/* CSS for custom time input to hide native icon but keep it clickable over our custom icon */}
                  <style dangerouslySetInnerHTML={{__html: `
                    input[type="time"]::-webkit-calendar-picker-indicator {
                      opacity: 0;
                      position: absolute;
                      right: 0;
                      width: 40px;
                      height: 100%;
                      cursor: pointer;
                      z-index: 10;
                    }
                    input[type="time"] {
                      position: relative;
                    }
                  `}} />

                  <div className="grid grid-cols-4 gap-6 mb-4 px-2">
                    <div className="text-sm font-bold text-blue-600">Days</div>
                    <div className="text-sm font-bold text-blue-600">Weekoffs</div>
                    <div className="text-sm font-bold text-blue-600">Start Times</div>
                    <div className="text-sm font-bold text-blue-600">End Time</div>
                  </div>
                  
                  {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((dayName, index) => {
                    const currentForm = viewMode === "bulk" ? bulkShiftForm : shiftForm;
                    const daily = currentForm.dailyTimings?.[index] || { startTime: "09:30:00", endTime: "18:30:00" };
                    const isOff = currentForm.weeklyOffDays.includes(index);
                    
                    return (
                      <div key={index} className="grid grid-cols-4 gap-6 items-center mb-4 px-2">
                        <div className="text-[15px] font-semibold text-slate-700">{dayName}</div>
                        
                        {/* Toggle Switch */}
                        <div>
                          <button
                            type="button"
                            onClick={() => handleWeeklyOffToggle(index, viewMode === "bulk")}
                            className={`relative w-14 h-7 rounded-full transition-colors duration-300 flex items-center px-1 focus:outline-none ${isOff ? 'bg-blue-600' : 'bg-slate-300'}`}
                          >
                            <div className={`w-5 h-5 rounded-full bg-white shadow-md transition-transform duration-300 transform ${isOff ? 'translate-x-7' : 'translate-x-0'}`}></div>
                          </button>
                        </div>
                        
                        {/* Start Time Input */}
                        <div className="relative flex items-center group">
                          <input 
                            type="time" 
                            step="1"
                            disabled={isOff}
                            required={!isOff}
                            value={daily.startTime}
                            onChange={(e) => {
                              const val = e.target.value;
                              const setter = viewMode === "bulk" ? setBulkShiftForm : setShiftForm;
                              setter(prev => {
                                const newDaily = [...prev.dailyTimings];
                                newDaily[index] = { ...newDaily[index], startTime: val };
                                return { ...prev, dailyTimings: newDaily };
                              });
                            }}
                            className={`w-full pl-4 pr-12 py-2.5 text-slate-700 font-medium border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all ${isOff ? 'bg-slate-50 text-slate-400 opacity-70' : 'bg-white hover:border-slate-400'}`}
                          />
                          <div className={`absolute right-2 w-8 h-8 rounded-full flex items-center justify-center pointer-events-none transition-colors ${isOff ? 'bg-slate-200 text-slate-400' : 'bg-slate-400 text-white group-focus-within:bg-blue-500'}`}>
                            <FaClock size={14} />
                          </div>
                        </div>
                        
                        {/* End Time Input */}
                        <div className="relative flex items-center group">
                          <input 
                            type="time" 
                            step="1"
                            disabled={isOff}
                            required={!isOff}
                            value={daily.endTime}
                            onChange={(e) => {
                              const val = e.target.value;
                              const setter = viewMode === "bulk" ? setBulkShiftForm : setShiftForm;
                              setter(prev => {
                                const newDaily = [...prev.dailyTimings];
                                newDaily[index] = { ...newDaily[index], endTime: val };
                                return { ...prev, dailyTimings: newDaily };
                              });
                            }}
                            className={`w-full pl-4 pr-12 py-2.5 text-slate-700 font-medium border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all ${isOff ? 'bg-slate-50 text-slate-400 opacity-70' : 'bg-white hover:border-slate-400'}`}
                          />
                          <div className={`absolute right-2 w-8 h-8 rounded-full flex items-center justify-center pointer-events-none transition-colors ${isOff ? 'bg-slate-200 text-slate-400' : 'bg-slate-400 text-white group-focus-within:bg-blue-500'}`}>
                            <FaClock size={14} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* GLOBAL WORKING HOURS */}
              <div className="mb-6 border border-gray-100 rounded-xl overflow-hidden shadow-sm">
                <div className="bg-blue-50/50 px-4 py-3 border-b border-gray-100">
                  <h3 className="text-xs font-bold text-blue-800 uppercase tracking-wider">Working Hours & Grace</h3>
                </div>
                <div className="p-4 bg-white grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <div>
                    <label className="text-xs font-bold text-blue-600 block mb-2">Working Hrs</label>
                    <div className="relative">
                      <input 
                        type="number" 
                        step="0.5"
                        min="1"
                        max="24"
                        value={viewMode === "bulk" ? bulkShiftForm.fullDayHours : shiftForm.fullDayHours}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          const setter = viewMode === "bulk" ? setBulkShiftForm : setShiftForm;
                          setter(prev => ({ ...prev, fullDayHours: val }));
                        }}
                        className="w-full p-2 text-sm border rounded-lg focus:ring-2 focus:ring-blue-500 pr-10" 
                        required 
                      />
                      <span className="absolute right-3 top-2.5 text-xs text-gray-500 font-bold">hrs</span>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-blue-600 block mb-2">Half Day Hrs</label>
                    <div className="relative">
                      <input 
                        type="number" 
                        step="0.5"
                        min="0.5"
                        max="24"
                        value={viewMode === "bulk" ? bulkShiftForm.halfDayHours : shiftForm.halfDayHours}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          const setter = viewMode === "bulk" ? setBulkShiftForm : setShiftForm;
                          setter(prev => ({ ...prev, halfDayHours: val }));
                        }}
                        className="w-full p-2 text-sm border rounded-lg focus:ring-2 focus:ring-blue-500 pr-10" 
                        required 
                      />
                      <span className="absolute right-3 top-2.5 text-xs text-gray-500 font-bold">hrs</span>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-blue-600 block mb-2">Grace Period (Minutes)</label>
                    <div className="relative">
                      <input 
                        type="number" 
                        step="1"
                        min="0"
                        value={viewMode === "bulk" ? bulkShiftForm.lateGracePeriod : shiftForm.lateGracePeriod}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          const setter = viewMode === "bulk" ? setBulkShiftForm : setShiftForm;
                          setter(prev => ({ ...prev, lateGracePeriod: val }));
                        }}
                        className="w-full p-2 text-sm border rounded-lg focus:ring-2 focus:ring-blue-500 pr-12" 
                        required 
                      />
                      <span className="absolute right-3 top-2.5 text-xs text-gray-500 font-bold">mins</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-auto flex gap-3">
                <button type="submit" disabled={saving || (viewMode === "bulk" && selectedEmployeeIds.length === 0)} className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-2 transition-all">
                  {saving ? "Saving..." : <><FaSave /> Save Shift</>}
                </button>
                {viewMode === "individual" && shifts.some(s => s.employeeId === selectedEmployee?.employeeId) && (
                  <button type="button" onClick={() => handleDeleteShift(selectedEmployee.employeeId)} className="bg-red-50 text-red-500 px-4 py-3 rounded-lg hover:bg-red-100 transition-all flex items-center justify-center">
                    <FaTrash />
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* ✅ MANAGE GROUPS MODAL */}
      {isGroupModalOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl w-[95%] md:w-full max-w-4xl h-[100vh] md:h-[80vh] flex flex-col md:flex-row overflow-hidden">
            {/* Left Panel: List */}
            <div className="w-full md:w-1/3 h-[50%] md:h-full bg-slate-50 border-r border-slate-200 flex flex-col border-b md:border-b-0">
              <div className="p-5 border-b border-slate-200 bg-white flex justify-between items-center">
                <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                  <FaLayerGroup className="text-blue-600" /> My Groups
                </h3>
                <button
                  type="button"
                  onClick={resetGroupForm}
                  className="text-xs bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1 cursor-pointer"
                >
                  <FaPlus size={10} /> Create New
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {groups.length === 0 && (<div className="text-center py-10 text-slate-400"><p>No groups created yet.</p></div>)}
                {groups.map(group => (
                  <div
                    key={group.id}
                    onClick={() => handleEditGroup(group)}
                    className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm flex justify-between items-center group cursor-pointer hover:border-blue-400 hover:shadow-md transition-all"
                  >
                    <div className="min-w-0 flex-1"><h4 className="font-bold text-slate-700 truncate">{group.name}</h4><p className="text-xs text-slate-500">{group.members.length} members</p></div>
                    <button onClick={(e) => { e.stopPropagation(); handleDeleteGroup(group.id); }} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"><FaTrash /></button>
                  </div>
                ))}
              </div>
              <div className="p-4 bg-slate-100 border-t border-slate-200"><div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">System</div><div onClick={() => setViewUnassigned(true)} className={`bg-white p-3 rounded-lg border shadow-sm cursor-pointer transition-all ${viewUnassigned ? 'border-orange-400 ring-1 ring-orange-400' : 'border-slate-200 hover:border-orange-300'}`}><div className="flex justify-between items-center"><h4 className={`font-bold text-sm ${viewUnassigned ? 'text-orange-700' : 'text-slate-600'}`}>Unassigned Employees</h4><span className={`text-xs px-2 py-0.5 rounded-full font-bold ${viewUnassigned ? 'bg-orange-100 text-orange-700' : 'bg-slate-200 text-slate-600'}`}>{getUnassignedEmployees().length}</span></div></div></div>
            </div>

            {/* Right Panel: Form */}
            <div className="w-full md:w-2/3 h-[50%] md:h-full flex flex-col bg-white">
              {viewUnassigned ? (
                <><div className="p-5 border-b border-slate-100 flex justify-between items-center bg-orange-50/50"><div><h3 className="font-bold text-xl text-orange-800 flex items-center gap-2"><FaExclamationCircle /> Unassigned Employees</h3></div><button onClick={() => setIsGroupModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-2 rounded-full hover:bg-slate-100"><FaTimes size={20} /></button></div><div className="p-6 flex-1 overflow-y-auto"><div className="grid grid-cols-1 md:grid-cols-2 gap-3">{getUnassignedEmployees().length === 0 ? (<div className="col-span-2 text-center py-12 text-slate-400"><FaCheck className="mx-auto mb-2 text-green-400" size={24} /><p>All employees assigned!</p></div>) : (getUnassignedEmployees().map(emp => (<div key={emp._id} className="flex items-center gap-3 p-3 border border-slate-200 rounded-lg bg-slate-50"><div className="w-8 h-8 rounded bg-white border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-600">{emp.name.charAt(0)}</div><div className="min-w-0"><p className="text-sm font-bold text-slate-700 truncate">{emp.name}</p><p className="text-xs text-slate-500">{emp.employeeId}</p></div></div>)))}</div></div></>
              ) : (
                <><div className="p-5 border-b border-slate-100 flex justify-between items-center"><div><h3 className="font-bold text-xl text-slate-800">{editingGroupId ? 'Edit Group' : 'Create New Group'}</h3></div><button onClick={() => setIsGroupModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-2 rounded-full hover:bg-slate-100"><FaTimes size={20} /></button></div><div className="p-6 flex-1 overflow-y-auto"><div className="mb-6"><label className="block text-sm font-bold text-slate-700 mb-2">Group Name</label><input type="text" placeholder="e.g. Marketing Team" value={groupForm.name} onChange={e => setGroupForm({ ...groupForm, name: e.target.value })} className="w-full border border-slate-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 outline-none" /></div><div className="mb-3 flex justify-between items-end"><label className="block text-sm font-bold text-slate-700">Select Members ({groupForm.members.length})</label><input type="text" placeholder="Search..." value={groupSearchTerm} onChange={e => setGroupSearchTerm(e.target.value)} className="text-sm border border-slate-300 rounded-md px-3 py-1.5 focus:border-blue-500 outline-none" /></div><div className="border border-slate-200 rounded-xl overflow-hidden max-h-80 overflow-y-auto bg-slate-50/50">{employees.filter(e => e.name.toLowerCase().includes(groupSearchTerm.toLowerCase())).map(emp => { const isSelected = groupForm.members.includes(emp._id); return (<div key={emp._id} onClick={() => toggleGroupMemberSelection(emp._id)} className={`flex items-center gap-3 p-3 border-b border-slate-100 cursor-pointer transition-colors ${isSelected ? 'bg-blue-50 hover:bg-blue-100' : 'hover:bg-white'}`}><div className={`w-5 h-5 rounded border flex items-center justify-center transition-all ${isSelected ? 'bg-blue-600 border-blue-600' : 'border-slate-300 bg-white'}`}>{isSelected && <FaCheck className="text-white text-xs" />}</div><div><p className={`text-sm font-semibold ${isSelected ? 'text-blue-900' : 'text-slate-700'}`}>{emp.name}</p><p className="text-xs text-slate-500">{emp.employeeId}</p></div></div>) })}</div></div><div className="p-5 border-t border-slate-100 flex justify-end gap-3 bg-slate-50">{editingGroupId && (<button onClick={resetGroupForm} className="px-5 py-2.5 text-sm font-semibold text-slate-600 hover:bg-white border border-transparent hover:border-slate-200 rounded-lg">Cancel Edit</button>)}<button onClick={handleSaveGroup} className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-md flex items-center gap-2">{editingGroupId ? <FaSave /> : <FaPlus size={12} />} {editingGroupId ? 'Update' : 'Create'}</button></div></>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DepartmentSettings;
