// --- START OF FILE App.jsx ---

import React, { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

// Layouts
import LayoutAdmin from "./components/admin/LayoutAdmin";
import LayoutEmployee from "./components/employee/LayoutEmployee";

// Master Imports
import MasterLogin from "./pages/master/MasterLogin";
import LayoutMaster from "./components/master/LayoutMaster";
import MasterDashboard from "./pages/master/MasterDashboard";
import MasterAdminUsers from "./pages/master/MasterAdminUsers";
import MasterSettings from "./pages/master/MasterSettings";
import MasterProfile from "./pages/master/MasterProfile";
// Pages
import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import SupportAdminDashboard from "./pages/support-admin/SupportAdminDashboard";
import EmployeeManagement from "./pages/EmployeeManagement";
import SupportAdminManagement from "./pages/SupportAdminManagement";
import AddEmployee from "./pages/AddEmployee";
import ReactivateEmployee from "./pages/ReactivateEmployee";
import EditEmployee from "./pages/EditEmployee";
import AdminViewAttendance from "./pages/AdminviewAttendance";
import Regularisation from "./pages/Regularisation";
import LeaveManagement from "./pages/LeaveManagement";
import AdminLeaveSummary from "./pages/AdminLeaveSummary";
import AdminProfile from "./pages/AdminProfile";
import SupportAdminProfile from "./pages/support-admin/SupportAdminProfile";
import SupportAdminLeaveRequests from "./pages/support-admin/SupportAdminLeaveRequests";
import EmployeeProfile from "./pages/EmployeeProfile";
import EmployeeLeaveSummary from "./pages/EmployeeLeaveSummary";
import AdminNotifications from "./pages/AdminNotifications";
import EmployeesOnLeaveToday from "./pages/EmployeesOnLeaveToday";
import ForgotPassword from "./pages/ForgotPassword";
import EmployeeAttendanceProfile from "./pages/EmployeeAttendanceProfile";
import SupportAdminAttendanceProfile from "./pages/SupportAdminAttendanceProfile";
import AdminNotices from "./pages/AdminNotices.jsx";
import AdminHolidayCalendarPage from "./pages/AdminHolidayCalendarPage";
import ChangePasswordPage from "./pages/ChangePasswordPage";
import SettingsPage from "./pages/SettingsPage";
import SupportAdminShiftSettings from "./pages/SupportAdminShiftSettings";
import SupportAdminLateRequests from "./pages/SupportAdminLateRequests";
import Payroll from "./pages/Payroll";
import SubsHome from "./SubscriptionPages/SubsHome"
const EmployeePayslip = lazy(() => import("./EmployeePages/EmployeePayslip"));
const ConnectWithEmployee = lazy(() => import("./EmployeePages/ConnectwithEmployee"));


// Attendance Features
import OvertimeManagement from "./pages/OvertimeManagement";
import PermissionHoursManagement from "./pages/PermissionHoursManagement";
import { OvertimeProvider } from "./context/OvertimeProvider";
import { PermissionHoursProvider } from "./context/PermissionHoursProvider";

// Providers
import { NoticeProvider } from "./context/NoticeProvider";
import HolidayCalendarProvider from "./context/HolidayCalendarProvider";
import CurrentEmployeeNotificationProvider from "./EmployeeContext/CurrentEmployeeNotificationProvider";
import CurrentEmployeeFieldTrackingProvider from "./EmployeeContext/CurrentEmployeeFieldTrackingProvider";
import { EmployeeProvider } from "./context/EmployeeProvider";

// Employee pages (Lazy Loaded for Performance)

import DuplicateLeaveSubmitted from "./EmployeePages/DuplicateLeaveSubmitted";
const EmployeeDashboard = lazy(() => import("./EmployeePages/EmployeeDashboard"));
const CurrentEmployeeAttendanceProfile = lazy(() => import("./EmployeePages/CurrentEmployeeAttendanceProfile"));
const LeaveWithModal = lazy(() => import("./EmployeePages/EmployeeLeavemanagement"));
const CurrentEmployeeHolidayCalendar = lazy(() => import("./EmployeePages/CurrentEmployeeHolidayCalendar"));
const CurrentEmployeeProfile = lazy(() => import("./EmployeePages/CurrentEmployeeProfile"));
const CurrentEmployeeNoticeBoard = lazy(() => import("./EmployeePages/CurrentEmployeeNoticeBoard"));
const OvertimeForm = lazy(() => import("./EmployeePages/EmployeeOvertimeForm"));
const NewEmployeeAttendance = lazy(() => import("./EmployeePages/EmployeeAttendance"));
const EmployeeDailyAttendance = lazy(() => import("./EmployeePages/EmployeeDailyAttendance"));
const EmployeeNotifications = lazy(() => import("./pages/EmployeeNotifications"));
const EmployeeTeamsPage = lazy(() => import("./EmployeePages/EmployeeTeamsPage"));
const EmployeeWorkTracker = lazy(() => import("./EmployeePages/EmployeeWorkTracker"));
const CurrentEmployeeFaceSetup = lazy(() => import("./EmployeePages/CurrentEmployeeFaceSetup"));


// Admin pages
import OvertimeAdmin from "./pages/OvertimeAdmin";
import AdminLeavePanel from "./pages/AdminLeavemanagmentPanel";
import AdminGroupPage from "./pages/AdminGroupPage";


// Route protection
import ProtectedRoute from "./components/ProtectedRoute";

import AdminLocationSettings from "./components/AdminLocationSettings";
const EmployeeWorkModeRequest = lazy(() => import("./EmployeePages/EmployeeWorkModeRequest"));
const RequestPunchOut = lazy(() => import("./EmployeePages/RequestPunchOut"));
import AdminLateRequests from "./pages/AdminLateRequests";
import MeetingGenerator from "./pages/meeting";
import TodayOverview from "./pages/TodayOverview";
const EmployeeViewRules = lazy(() => import("./EmployeePages/EmployeeViewRules"));
import AdminRulesPost from "./pages/AdminRulespost";
import PaymentSuccess from "./SubscriptionPages/PaymentSuccess";
import ManageLogins from "./pages/master/Managelogins";
import Customize from "./pages/master/Customize";
import CustomizingAdmin from "./pages/master/CustomizingAdmin";
import SendOnboardingForm from "./pages/InviteEmployee";
import EmployeeOnboarding from "./pages/EmployeeOnboarding";
import SuperAdminIssues from "./pages/SuperAdminIssues";
import AdminIssues from "./pages/AdminIssues";
const EmployeeIssues = lazy(() => import("./pages/EmployeeIssues"));
import AdminLiveTracking from "./pages/AdminLiveTracking";
import OfferLetterPage from "./pages/OfferLetterPage";
import GeneralLettersPage from "./pages/GeneralLettersPage";
import AdminDemoRequests from "./pages/master/Admindemorequests";
import RequestDemo from "./pages/Requestdemo";
import PayrollPage from "./pages/PayrollManagement";
import Induction from "./pages/Induction";
import DocVerifyInvite from "./pages/DocVerifyInvite";
import DocVerifyAdmin from "./pages/DocVerifyAdmin";
import DocumentVerificationForm from "./pages/DocumentVerificationForm";
import AdminResignation from "./pages/AdminResignation";
const EmployeeResignation = lazy(() => import("./EmployeePages/EmployeeResignation"));
import HRChecklist from "./pages/HRChecklist";
import AdminWelcomeKits from "./pages/Adminwelcomekits";
import WhatsNew from "./pages/versionpage";
import DomainSettings from "./pages/Domainsettings";
import EditEmailTemplate from "./pages/EditEmailTemplate";
import AdminFieldTracking from "./pages/tracker/AdminFieldTracking";
const EmployeeFieldWork = lazy(() => import("./pages/tracker/EmployeeFieldWork"));
import AdminWorkReports from "./pages/AdminWorkReports";
import AdminExpenseDashboard from "./pages/AdminExpense";
const AddExpense = lazy(() => import("./EmployeePages/AddExpense"));
import PortfolioPage from "./pages/PortfolioPage";

// ----------------------------------------------------------------------
// ✅ 1. NEW COMPONENT: Redirects logged-in users away from Public Pages
// ----------------------------------------------------------------------
const PublicRoute = ({ children }) => {
  // 1. Check Master Login
  const masterToken = sessionStorage.getItem("masterToken");
  if (masterToken) {
    return <Navigate to="/master/dashboard" replace />;
  }

  // 2. Check Regular User (Admin/Employee)
  const token = sessionStorage.getItem("token") || sessionStorage.getItem("token");
  const userStr = sessionStorage.getItem("hrmsUser") || sessionStorage.getItem("hrmsUser");

  if (token && userStr) {
    try {
      const user = JSON.parse(userStr);
      // Normalized role check
      const role = user.role ? user.role.toLowerCase() : "";

      if (role === "admin") {
        return <Navigate to="/admin/dashboard" replace />;
      }
      if (role === "support-admin") {
        return <Navigate to="/support-admin/dashboard" replace />;
      }
      if (role === "employee") {
        return <Navigate to="/employee/dashboard" replace />;
      }
    } catch (error) {
      console.error("Error parsing user data, staying on public page.");
    }
  }

  // Not logged in? Render the page (SubsHome or Login)
  return children;
};

// ----------------------------------------------------------------------
// Existing Master Protection
// ----------------------------------------------------------------------
const ProtectedMasterRoute = ({ children }) => {
  const isMaster = sessionStorage.getItem("masterToken");
  return isMaster ? children : <MasterLogin />;
};

function App() {
  return (
    <Routes>
      {/* 
         ✅ 2. WRAP PUBLIC ROUTES 
         If user is logged in, these will auto-redirect to dashboard 
      */}
      <Route
        path="/"
        element={
          <PublicRoute>
            <SubsHome />
          </PublicRoute>
        }
      />

      <Route
        path="/request-demo"
        element={
          <PublicRoute>
            <RequestDemo />
          </PublicRoute>
        }

      />
      <Route
        path="/login"
        element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        }
      />

      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/payment-success" element={<PaymentSuccess />} />
      <Route path="/employee-onboarding" element={<EmployeeOnboarding />} />
      <Route path="/document-verification" element={<DocumentVerificationForm />} />
      <Route path="/portfolio/:employeeId" element={<PortfolioPage />} />

      {/* ------------------ MASTER ROUTES ------------------ */}
      {/* 
         Master Login is also a public route in essence, 
         but we handle the redirect inside the login logic mostly. 
         However, wrapping it prevents double login.
      */}
      <Route
        path="/master"
        element={
          <PublicRoute>
            <MasterLogin />
          </PublicRoute>
        }
      />

      <Route
        path="/master"
        element={
          <ProtectedMasterRoute>
            <LayoutMaster />
          </ProtectedMasterRoute>
        }
      >
        <Route path="dashboard" element={<MasterDashboard />} />
        <Route path="admins" element={<MasterAdminUsers />} />
        <Route path="settings" element={<MasterSettings />} />
        <Route path="manage-logins" element={<ManageLogins />} />
        <Route path="customize" element={<Customize />} />
        <Route path="customizing-admin/:id" element={<CustomizingAdmin />} />
        <Route path="manage-issues" element={<SuperAdminIssues />} />
        <Route path="manage-demo-requests" element={<AdminDemoRequests />} />
        <Route path="domain-settings" element={<DomainSettings />} />
        <Route path="profile" element={<MasterProfile />} />

      </Route>


      {/* ------------------ ADMIN ROUTES ------------------ */}
      <Route
        element={
          <ProtectedRoute allow={["admin", "support-admin"]}>
            <EmployeeProvider>
              <LayoutAdmin />
            </EmployeeProvider>
          </ProtectedRoute>
        }
      >
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/support-admin/dashboard" element={<SupportAdminDashboard />} />
        <Route path="/support-admin/my-attendance" element={<EmployeeDailyAttendance />} />
        <Route path="/admin/profile" element={<AdminProfile />} />
        <Route path="/support-admin/profile" element={<SupportAdminProfile />} />
        <Route path="/support-admin/leave-management" element={<LeaveWithModal />} />
        <Route path="/support-admin/payslip" element={<EmployeePayslip />} />
        
        {/* Support Admin Employee-Like Features */}
        <Route path="/support-admin/expenses" element={<AddExpense />} />
        <Route path="/support-admin/conversations" element={<ConnectWithEmployee />} />
        <Route path="/support-admin/chatting" element={<ConnectWithEmployee />} />
        <Route path="/support-admin/requestworkmode" element={<EmployeeWorkModeRequest />} />
        <Route path="/support-admin/daily-work-tracker" element={<EmployeeWorkTracker />} />
        <Route path="/support-admin/issues" element={<EmployeeIssues />} />
        <Route path="/support-admin/notices" element={<CurrentEmployeeNoticeBoard />} />
        <Route path="/support-admin/empovertime" element={<OvertimeForm />} />
        <Route path="/support-admin/resignation" element={<EmployeeResignation />} />
        <Route
          path="/support-admin/field-work"
          element={
            <CurrentEmployeeFieldTrackingProvider>
              <EmployeeFieldWork />
            </CurrentEmployeeFieldTrackingProvider>
          }
        />

        <Route path="/employees" element={<EmployeeManagement />} />
        <Route path="/support-admin/management" element={<SupportAdminManagement />} />
        <Route path="/employees/add" element={<AddEmployee />} />
        <Route path="/employees/reactivate/:id" element={<ReactivateEmployee />} />
        <Route path="/employees/edit/:id" element={<EditEmployee />} />
        <Route path="/employee/:id/profile" element={<EmployeeProfile />} />
        <Route path="/attendance" element={<AdminViewAttendance />} />
        <Route path="/attendance/regularisation" element={<Regularisation />} />
        <Route path="/admin/expense" element={<AdminExpenseDashboard />} />


        <Route
          path="/attendance/overtime"
          element={
            <OvertimeProvider>
              <OvertimeManagement />
            </OvertimeProvider>
          }
        />

        <Route
          path="/attendance/permissions"
          element={
            <PermissionHoursProvider>
              <PermissionHoursManagement />
            </PermissionHoursProvider>
          }
        />

        <Route path="/attendance/profile/:employeeId" element={<EmployeeAttendanceProfile />} />
        <Route path="/support-admin/attendance/profile/:employeeId" element={<SupportAdminAttendanceProfile />} />
        <Route path="/leave-management" element={<LeaveManagement />} />
        <Route path="/admin/leave-summary" element={<AdminLeaveSummary />} />
        <Route path="/admin/settings" element={<SettingsPage />} />
        <Route path="/admin/support-admin-settings" element={<SupportAdminShiftSettings />} />
        <Route path="/admin/support-admin-late-requests" element={<SupportAdminLateRequests />} />
        <Route path="/admin/field-tracking" element={<AdminFieldTracking />} />
        <Route path="/admin/shifttype" element={<AdminLocationSettings />} />
        <Route path="/admin/payroll" element={<Payroll />} />
        <Route path="/admin/notifications" element={<AdminNotifications />} />
        <Route path="/admin/on-leave-today" element={<EmployeesOnLeaveToday />} />
        <Route path="/admin/onboarding-email" element={<SendOnboardingForm />} />
        {/* 🔥 GROUP MANAGEMENT */}
        <Route path="/admin/groups" element={<AdminGroupPage />} />

        <Route
          path="/admin/notices"
          element={
            <NoticeProvider>
              <AdminNotices />
            </NoticeProvider>
          }
        />

        <Route path="/admin/change-password" element={<ChangePasswordPage />} />
        <Route path="/admin/holiday-calendar" element={<AdminHolidayCalendarPage />} />
        <Route path="/admin/admin-overtime" element={<OvertimeAdmin />} />
        <Route path="/admin/admin-Leavemanage" element={<AdminLeavePanel />} />
        <Route path="/admin/late-requests" element={<AdminLateRequests />} />
        <Route path="/admin/meeting" element={<MeetingGenerator />} />
        <Route path="/admin/today-overview" element={<TodayOverview />} />
        <Route path="/admin/rules" element={<AdminRulesPost />} />
        <Route path="/admin/issues" element={<AdminIssues />} />
        <Route path="/admin/live-tracking" element={<AdminLiveTracking />} />
        <Route path="/admin/work-reports" element={<AdminWorkReports />} />
        <Route path="/admin/idletime-tracking" element={<AdminLiveTracking />} />
        <Route path="/admin/setup-face" element={<CurrentEmployeeFaceSetup />} />
        <Route path="/admin/induction" element={<Induction />} />
        <Route path="/admin/offer-letter" element={<OfferLetterPage />} />
        <Route path="/admin/general-letters" element={<GeneralLettersPage />} />
        <Route path="/admin/payrollcandidates" element={<PayrollPage />} />
        <Route path="/admin/doc-verify-invite" element={<DocVerifyInvite />} />
        <Route path="/admin/edit-email-template" element={<EditEmailTemplate />} />
        <Route path="/admin/doc-verify-portal" element={<DocVerifyAdmin />} />
        <Route path="/admin/resignation" element={<AdminResignation />} />
        <Route path="/admin/hr-checklist" element={<HRChecklist />} />
        <Route path="/admin/welcome-kits-management" element={<AdminWelcomeKits />} />
        <Route path="/admin/whats-new" element={<WhatsNew />} />
        <Route path="/admin/conversations" element={<ConnectWithEmployee />} />
        <Route path="/support-admin/whats-new" element={<WhatsNew />} />

      </Route>

      {/* ------------------ EMPLOYEE ROUTES ------------------ */}
      <Route
        element={
          <ProtectedRoute role="employee">
            <CurrentEmployeeNotificationProvider>
              <CurrentEmployeeFieldTrackingProvider>
                <NoticeProvider>
                  <Suspense fallback={<div className="flex h-screen w-full items-center justify-center bg-gray-50"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>}>
                    <LayoutEmployee />
                  </Suspense>
                </NoticeProvider>
              </CurrentEmployeeFieldTrackingProvider>
            </CurrentEmployeeNotificationProvider>
          </ProtectedRoute>
        }
      >
        <Route path="/employee/dashboard" element={<EmployeeDashboard />} />
        <Route path="/employee/profile" element={<CurrentEmployeeProfile />} />
        <Route path="/employee/attendance" element={<CurrentEmployeeAttendanceProfile />} />
        <Route path="/employee/notifications" element={<EmployeeNotifications />} />
        <Route path="/employee/leave-management" element={<LeaveWithModal />} />
        <Route path="/employee/empovertime" element={<OvertimeForm />} />
        <Route path="/employee/reuestworkmode" element={<EmployeeWorkModeRequest />} />
        <Route path="/employee/requestpunchout" element={<RequestPunchOut />} />
        <Route path="/employee/my-attendence" element={<EmployeeDailyAttendance />} />
        <Route path="/employee/new-attendence" element={<NewEmployeeAttendance />} />
        <Route path="/employee/rules" element={<EmployeeViewRules />} />
        <Route path="/employee/payslip" element={<EmployeePayslip />} />
        <Route path="/employee/conversations" element={<ConnectWithEmployee />} />
        <Route path="/employee/chatting" element={<ConnectWithEmployee />} />
        <Route path="/employee/field-work" element={<EmployeeFieldWork />} />
        <Route path="/employee/daily-work-tracker" element={<EmployeeWorkTracker />} />
        <Route path="/employee/setup-face" element={<CurrentEmployeeFaceSetup />} />
        <Route path="/employee/issues" element={<EmployeeIssues />} />

        <Route
          path="/employee/teams"
          element={<EmployeeTeamsPage />}
        />


        <Route
          path="/employee/holiday-calendar"
          element={
            <HolidayCalendarProvider>
              <CurrentEmployeeHolidayCalendar />
            </HolidayCalendarProvider>
          }
        />

        <Route path="/employee/notices" element={<CurrentEmployeeNoticeBoard />} />
        <Route path="/employee/leave-summary" element={<EmployeeLeaveSummary />} />
        <Route path="/employee/change-password" element={<ChangePasswordPage />} />
        <Route path="/employee/resignation" element={<EmployeeResignation />} />
        <Route path="/employee/expenses" element={<AddExpense />} />
      </Route>
       {/* DUPLICATE LEAVE SUBMISSION PAGE */}
      <Route
        path="/employee/leave-already-submitted"
        element={
          <ProtectedRoute role="employee">
            <DuplicateLeaveSubmitted />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

export default App;
