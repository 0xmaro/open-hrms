/**
 * Demo data for development. Safe to run more than once (upserts).
 * Demo users all get the password from SEED_DEFAULT_PASSWORD.
 */
import 'dotenv/config';
import { PrismaClient, type Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const password = process.env.SEED_DEFAULT_PASSWORD;
if (!password) {
  console.error('Set SEED_DEFAULT_PASSWORD in .env before seeding.');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data in production.');
  process.exit(1);
}

const d = (s: string) => new Date(`${s}T00:00:00Z`);

async function main() {
  const passwordHash = await bcrypt.hash(password!, 12);

  const schedule =
    (await prisma.workSchedule.findFirst({ where: { isDefault: true } })) ??
    (await prisma.workSchedule.create({
      data: { name: 'Standard (Sun–Thu 08:00–17:00)', startTime: '08:00', endTime: '17:00', graceMinutes: 15, workDays: [0, 1, 2, 3, 4], isDefault: true },
    }));

  const depts = [
    { code: 'HR', nameEn: 'Human Resources', nameAr: 'الموارد البشرية' },
    { code: 'ENG', nameEn: 'Engineering', nameAr: 'الهندسة' },
    { code: 'SALES', nameEn: 'Sales', nameAr: 'المبيعات' },
    { code: 'FIN', nameEn: 'Finance', nameAr: 'المالية' },
  ];
  const dept: Record<string, string> = {};
  for (const x of depts) {
    dept[x.code] = (await prisma.department.upsert({ where: { code: x.code }, update: {}, create: x })).id;
  }

  const positions = [
    { key: 'HRM', titleEn: 'HR Manager', titleAr: 'مدير الموارد البشرية', dep: 'HR' },
    { key: 'EM', titleEn: 'Engineering Manager', titleAr: 'مدير الهندسة', dep: 'ENG' },
    { key: 'SE', titleEn: 'Software Engineer', titleAr: 'مهندس برمجيات', dep: 'ENG' },
    { key: 'AE', titleEn: 'Account Executive', titleAr: 'مسؤول مبيعات', dep: 'SALES' },
    { key: 'ACC', titleEn: 'Accountant', titleAr: 'محاسب', dep: 'FIN' },
    { key: 'CEO', titleEn: 'General Manager', titleAr: 'المدير العام', dep: 'HR' },
  ];
  const pos: Record<string, string> = {};
  for (const p of positions) {
    const existing = await prisma.position.findFirst({ where: { titleEn: p.titleEn } });
    pos[p.key] =
      existing?.id ??
      (await prisma.position.create({ data: { titleEn: p.titleEn, titleAr: p.titleAr, departmentId: dept[p.dep] } })).id;
  }

  type Seed = {
    no: string; en: [string, string]; ar: [string, string]; email: string; gender: 'MALE' | 'FEMALE';
    dep: string; pos: string; manager?: string; role: Role; basic: number; housing: number; transport: number;
  };
  const people: Seed[] = [
    { no: 'E0001', en: ['Faisal', 'Alharbi'], ar: ['فيصل', 'الحربي'], email: 'admin@mawrid.local', gender: 'MALE', dep: 'HR', pos: 'CEO', role: 'ADMIN', basic: 30000, housing: 7500, transport: 1500 },
    { no: 'E0002', en: ['Noura', 'Alqahtani'], ar: ['نورة', 'القحطاني'], email: 'hr@mawrid.local', gender: 'FEMALE', dep: 'HR', pos: 'HRM', manager: 'E0001', role: 'HR', basic: 18000, housing: 4500, transport: 1000 },
    { no: 'E0003', en: ['Khalid', 'Alotaibi'], ar: ['خالد', 'العتيبي'], email: 'manager@mawrid.local', gender: 'MALE', dep: 'ENG', pos: 'EM', manager: 'E0001', role: 'MANAGER', basic: 22000, housing: 5500, transport: 1000 },
    { no: 'E0004', en: ['Sara', 'Alshehri'], ar: ['سارة', 'الشهري'], email: 'employee@mawrid.local', gender: 'FEMALE', dep: 'ENG', pos: 'SE', manager: 'E0003', role: 'EMPLOYEE', basic: 14000, housing: 3500, transport: 800 },
    { no: 'E0005', en: ['Omar', 'Alzahrani'], ar: ['عمر', 'الزهراني'], email: 'omar@mawrid.local', gender: 'MALE', dep: 'ENG', pos: 'SE', manager: 'E0003', role: 'EMPLOYEE', basic: 12000, housing: 3000, transport: 800 },
    { no: 'E0006', en: ['Reem', 'Almutairi'], ar: ['ريم', 'المطيري'], email: 'reem@mawrid.local', gender: 'FEMALE', dep: 'SALES', pos: 'AE', manager: 'E0001', role: 'EMPLOYEE', basic: 10000, housing: 2500, transport: 800 },
    { no: 'E0007', en: ['Abdullah', 'Alghamdi'], ar: ['عبدالله', 'الغامدي'], email: 'abdullah@mawrid.local', gender: 'MALE', dep: 'FIN', pos: 'ACC', manager: 'E0002', role: 'EMPLOYEE', basic: 11000, housing: 2750, transport: 800 },
  ];

  const empId: Record<string, string> = {};
  for (const p of people) {
    const e = await prisma.employee.upsert({
      where: { employeeNo: p.no },
      update: {},
      create: {
        employeeNo: p.no, firstNameEn: p.en[0], lastNameEn: p.en[1], firstNameAr: p.ar[0], lastNameAr: p.ar[1],
        workEmail: p.email, gender: p.gender, nationality: 'SA', hireDate: d('2024-01-07'), status: 'ACTIVE',
        departmentId: dept[p.dep], positionId: pos[p.pos], scheduleId: schedule.id,
        managerId: p.manager ? empId[p.manager] : null,
      },
    });
    empId[p.no] = e.id;
    await prisma.user.upsert({
      where: { email: p.email },
      update: {},
      create: { email: p.email, passwordHash, role: p.role, employeeId: e.id },
    });
    await prisma.salaryStructure.upsert({
      where: { employeeId: e.id },
      update: {},
      create: { employeeId: e.id, basic: p.basic },
    });
    if (!(await prisma.salaryComponent.count({ where: { employeeId: e.id } }))) {
      await prisma.salaryComponent.createMany({
        data: [
          { employeeId: e.id, type: 'ALLOWANCE', code: 'HOUSING', nameEn: 'Housing allowance', nameAr: 'بدل سكن', amount: p.housing },
          { employeeId: e.id, type: 'ALLOWANCE', code: 'TRANSPORT', nameEn: 'Transport allowance', nameAr: 'بدل نقل', amount: p.transport },
        ],
      });
    }
  }

  await prisma.department.update({ where: { code: 'HR' }, data: { managerId: empId.E0002 } });
  await prisma.department.update({ where: { code: 'ENG' }, data: { managerId: empId.E0003 } });

  // Default leave types. Day counts are editable defaults; check them against current labour law.
  const leaveTypes = [
    { code: 'ANNUAL', nameEn: 'Annual leave', nameAr: 'إجازة سنوية', annualDays: 21, isPaid: true },
    { code: 'SICK', nameEn: 'Sick leave', nameAr: 'إجازة مرضية', annualDays: 30, isPaid: true, requiresAttachment: true },
    { code: 'UNPAID', nameEn: 'Unpaid leave', nameAr: 'إجازة بدون راتب', annualDays: 30, isPaid: false },
    { code: 'HAJJ', nameEn: 'Hajj leave', nameAr: 'إجازة الحج', annualDays: 10, isPaid: true },
    { code: 'MARRIAGE', nameEn: 'Marriage leave', nameAr: 'إجازة زواج', annualDays: 5, isPaid: true },
    { code: 'BEREAVEMENT', nameEn: 'Bereavement leave', nameAr: 'إجازة وفاة', annualDays: 5, isPaid: true },
  ];
  const year = new Date().getUTCFullYear();
  for (const lt of leaveTypes) {
    const t = await prisma.leaveType.upsert({ where: { code: lt.code }, update: {}, create: lt });
    for (const id of Object.values(empId)) {
      await prisma.leaveBalance.upsert({
        where: { employeeId_leaveTypeId_year: { employeeId: id, leaveTypeId: t.id, year } },
        update: {},
        create: { employeeId: id, leaveTypeId: t.id, year, entitled: lt.annualDays },
      });
    }
  }

  console.log('Seed complete. Demo logins (password = SEED_DEFAULT_PASSWORD):');
  for (const p of people.slice(0, 4)) console.log(`  ${p.role.padEnd(8)} ${p.email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
