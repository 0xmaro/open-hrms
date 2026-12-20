export type Role = 'ADMIN' | 'HR' | 'MANAGER' | 'EMPLOYEE';
export type EmployeeStatus = 'ONBOARDING' | 'ACTIVE' | 'ON_LEAVE' | 'SUSPENDED' | 'OFFBOARDING' | 'TERMINATED';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface Named { firstNameEn: string; lastNameEn: string; firstNameAr?: string | null; lastNameAr?: string | null }
export interface Dept { id: string; code?: string; nameEn: string; nameAr: string; parentId?: string | null; managerId?: string | null; manager?: (Named & { id: string }) | null; _count?: { employees: number } }
export interface Position { id: string; titleEn: string; titleAr: string; departmentId?: string | null; department?: Dept | null }

export interface EmployeeSummary extends Named {
  id: string; employeeNo: string; workEmail?: string; phone?: string | null; status: EmployeeStatus;
  employmentType?: string; hireDate?: string; department?: Dept | null; position?: Position | null;
  manager?: (Named & { id: string }) | null;
}
export interface Employee extends EmployeeSummary {
  nationalId?: string | null; nationality?: string | null; gender?: 'MALE' | 'FEMALE' | null; dateOfBirth?: string | null;
  endDate?: string | null; departmentId?: string | null; positionId?: string | null; managerId?: string | null; scheduleId?: string | null;
  schedule?: Schedule | null;
  user?: { id: string; email: string; role: Role; isActive: boolean; lastLoginAt?: string | null } | null;
  _count?: { directReports: number; documents: number };
}

export interface Me {
  id: string; email: string; role: Role; preferredLocale: 'ar' | 'en'; permissions: string[];
  employee: (EmployeeSummary & { id: string }) | null;
}

export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number; totalPages: number }

export interface AttendanceRecord {
  id: string; employeeId: string; date: string; checkIn: string | null; checkOut: string | null;
  workedMinutes: number; lateMinutes: number; status: string; source: string; note?: string | null;
  employee?: EmployeeSummary;
}
export interface Schedule { id: string; name: string; startTime: string; endTime: string; graceMinutes: number; workDays: number[]; isDefault: boolean; _count?: { employees: number } }

export interface LeaveType { id: string; code: string; nameEn: string; nameAr: string; annualDays: number; isPaid: boolean; requiresAttachment: boolean; isActive: boolean }
export interface LeaveBalance { leaveType: LeaveType; year: number; entitled: number; used: number; pending: number; remaining: number }
export interface LeaveRequest {
  id: string; employeeId: string; leaveType: LeaveType; startDate: string; endDate: string; days: string; reason?: string | null;
  status: LeaveStatus; decidedAt?: string | null; decisionNote?: string | null; createdAt: string;
  employee: EmployeeSummary & { managerId: string | null }; approver?: (Named & { id: string }) | null;
}

export interface Notification { id: string; type: string; titleEn: string; titleAr: string; bodyEn?: string | null; bodyAr?: string | null; readAt: string | null; createdAt: string; data?: Record<string, unknown> | null }

export interface SalaryComponent { id?: string; type: 'ALLOWANCE' | 'DEDUCTION'; code: string; nameEn: string; nameAr: string; amount: string | number }
export interface SalaryRow extends EmployeeSummary { salary: { basic: string; currency: string } | null; salaryComponents: SalaryComponent[] }
export interface PayslipLine { type: 'EARNING' | 'ALLOWANCE' | 'DEDUCTION'; code: string; nameEn: string; nameAr: string; amount: string }
export interface Payslip {
  id: string; runId: string; employeeId: string; basic: string; totalAllowances: string; totalDeductions: string; net: string;
  lines: PayslipLine[]; employee?: EmployeeSummary; run?: { id: string; periodYear: number; periodMonth: number; status: string };
}
export interface PayrollRun { id: string; periodYear: number; periodMonth: number; status: 'DRAFT' | 'APPROVED' | 'PAID'; totalNet: string; approvedAt?: string | null; createdAt: string; payslips?: Payslip[]; _count?: { payslips: number } }

export interface User { id: string; email: string; role: Role; isActive: boolean; lastLoginAt: string | null; employee: (Named & { id: string; employeeNo: string }) | null }
