import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { Layout } from './components/Layout';
import { Loading } from './components/ui';
import { LoginPage } from './pages/Login';
import { DashboardPage } from './pages/Dashboard';
import { EmployeesPage } from './pages/Employees';
import { EmployeeDetailPage } from './pages/EmployeeDetail';
import { MyAttendancePage, TeamAttendancePage } from './pages/Attendance';
import { MyLeavePage, ApprovalsPage } from './pages/Leave';
import { PayrollPage, PayrollRunPage, MyPayslipsPage, PayslipPage } from './pages/Payroll';
import { OrganizationPage } from './pages/Organization';
import { SettingsPage } from './pages/Settings';
import { UsersPage } from './pages/Users';
import { NotificationsPage } from './pages/Notifications';
import { ProfilePage } from './pages/Profile';

function Guard({ perms, children }: { perms?: string[]; children: React.ReactNode }) {
  const { can } = useAuth();
  if (perms && !can(...perms)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const { me, loading } = useAuth();
  if (loading) return <Loading />;
  if (!me) {
    return (
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="my/attendance" element={<MyAttendancePage />} />
        <Route path="my/leave" element={<MyLeavePage />} />
        <Route path="my/payslips" element={<MyPayslipsPage />} />
        <Route path="payslips/:id" element={<PayslipPage />} />
        <Route path="approvals" element={<Guard perms={['leave.approve.team', 'leave.approve.all']}><ApprovalsPage /></Guard>} />
        <Route path="employees" element={<Guard perms={['employees.read.all', 'employees.read.team']}><EmployeesPage /></Guard>} />
        <Route path="employees/:id" element={<EmployeeDetailPage />} />
        <Route path="attendance" element={<Guard perms={['attendance.read.all', 'attendance.read.team']}><TeamAttendancePage /></Guard>} />
        <Route path="payroll" element={<Guard perms={['payroll.manage']}><PayrollPage /></Guard>} />
        <Route path="payroll/runs/:id" element={<Guard perms={['payroll.manage']}><PayrollRunPage /></Guard>} />
        <Route path="organization" element={<Guard perms={['org.manage']}><OrganizationPage /></Guard>} />
        <Route path="settings" element={<Guard perms={['leave.configure', 'attendance.configure']}><SettingsPage /></Guard>} />
        <Route path="users" element={<Guard perms={['users.manage']}><UsersPage /></Guard>} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
