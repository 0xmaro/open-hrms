import { z } from 'zod';
import { isoDate, pagination, uuid } from '../../lib/common.js';
import { passwordRule } from '../../lib/password.js';

const fields = {
  employeeNo: z.string().trim().min(1).max(30),
  firstNameEn: z.string().trim().min(1).max(80),
  lastNameEn: z.string().trim().min(1).max(80),
  firstNameAr: z.string().trim().max(80).nullable().optional(),
  lastNameAr: z.string().trim().max(80).nullable().optional(),
  workEmail: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(30).nullable().optional(),
  nationalId: z.string().trim().max(30).nullable().optional(),
  nationality: z.string().trim().max(60).nullable().optional(),
  gender: z.enum(['MALE', 'FEMALE']).nullable().optional(),
  dateOfBirth: isoDate.nullable().optional(),
  hireDate: isoDate,
  employmentType: z.enum(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN']).optional(),
  departmentId: uuid.nullable().optional(),
  positionId: uuid.nullable().optional(),
  managerId: uuid.nullable().optional(),
  scheduleId: uuid.nullable().optional(),
};

export const createEmployeeSchema = z.object({
  ...fields,
  /** Optional login account created together with the employee. */
  account: z
    .object({
      role: z.enum(['ADMIN', 'HR', 'MANAGER', 'EMPLOYEE']).default('EMPLOYEE'),
      password: z.string().regex(passwordRule.regex, passwordRule.message),
      preferredLocale: z.enum(['ar', 'en']).default('ar'),
    })
    .optional(),
});

export const updateEmployeeSchema = z.object(fields).partial();

export const statusSchema = z.object({
  status: z.enum(['ONBOARDING', 'ACTIVE', 'ON_LEAVE', 'SUSPENDED', 'OFFBOARDING', 'TERMINATED']),
  endDate: isoDate.nullable().optional(),
  note: z.string().max(500).optional(),
});

export const listEmployeesQuery = pagination.extend({
  q: z.string().trim().max(100).optional(),
  departmentId: uuid.optional(),
  status: statusSchema.shape.status.optional(),
  managerId: uuid.optional(),
});
