import type { en } from './en';

type Dict<T> = { [K in keyof T]: T[K] extends string ? string : Dict<T[K]> };

export const ar: Dict<typeof en> = {
  app: { name: 'مورد', tagline: 'إدارة الموارد البشرية' },
  nav: {
    me: 'مساحتي', team: 'الفريق', admin: 'الإدارة', dashboard: 'الرئيسية', myAttendance: 'حضوري', myLeave: 'إجازاتي',
    myPayslips: 'قسائم راتبي', approvals: 'الموافقات', employees: 'الموظفون', attendance: 'الحضور', payroll: 'الرواتب',
    organization: 'الهيكل التنظيمي', settings: 'الإعدادات', users: 'المستخدمون والصلاحيات', notifications: 'الإشعارات',
  },
  auth: { logout: 'تسجيل الخروج' },
  login: {
    title: 'تسجيل الدخول', subtitle: 'استخدم بريد العمل للمتابعة.', email: 'البريد الإلكتروني', password: 'كلمة المرور', submit: 'دخول',
    headline: 'فريقك كله في مكان واحد هادئ.', pitch: 'الحضور والإجازات والرواتب بالعربية والإنجليزية، لفرق الموارد البشرية والموظفين.',
  },
  role: { ADMIN: 'مدير النظام', HR: 'الموارد البشرية', MANAGER: 'مدير', EMPLOYEE: 'موظف' },
  status: {
    ONBOARDING: 'قيد التعيين', ACTIVE: 'على رأس العمل', ON_LEAVE: 'في إجازة', SUSPENDED: 'موقوف', OFFBOARDING: 'قيد إنهاء الخدمة', TERMINATED: 'منتهي الخدمة',
    PRESENT: 'حاضر', LATE: 'متأخر', ABSENT: 'غائب', INCOMPLETE: 'غير مكتمل', HOLIDAY: 'عطلة', NOT_IN: 'لم يحضر بعد',
    PENDING: 'قيد الانتظار', APPROVED: 'مقبول', REJECTED: 'مرفوض', CANCELLED: 'ملغى', DRAFT: 'مسودة', PAID: 'مدفوع',
  },
  empType: { FULL_TIME: 'دوام كامل', PART_TIME: 'دوام جزئي', CONTRACT: 'عقد', INTERN: 'متدرب' },
  days: { 0: 'الأحد', 1: 'الاثنين', 2: 'الثلاثاء', 3: 'الأربعاء', 4: 'الخميس', 5: 'الجمعة', 6: 'السبت' },
  common: {
    add: 'إضافة', all: 'الكل', cancel: 'إلغاء', save: 'حفظ', edit: 'تعديل', delete: 'حذف', yes: 'نعم', no: 'لا', retry: 'إعادة المحاولة',
    loading: 'جارٍ التحميل…', empty: 'لا توجد بيانات بعد', next: 'التالي', prev: 'السابق', total: 'الإجمالي: {{count}}', total_label: 'الإجمالي',
    from: 'من', to: 'إلى', date: 'التاريخ', days: 'يوم', period: 'الفترة', note: 'ملاحظة', print: 'طباعة', exportCsv: 'تصدير CSV',
    viewAll: 'عرض الكل', unassigned: 'غير محدد', confirmDelete: 'هل تريد حذف هذا العنصر؟',
    menu: 'القائمة', close: 'إغلاق', skipToContent: 'تخطي إلى المحتوى', amount: 'المبلغ',
  },
  errors: {
    server: 'حدثت مشكلة في الخادم. حاول مرة أخرى.', network: 'تعذّر الاتصال بالخادم. تحقق من الاتصال.',
    forbidden: 'ليست لديك صلاحية للقيام بذلك.', unknown: 'حدث خطأ ما.',
  },
  dash: {
    hello: 'أهلًا {{name}}', headcount: 'عدد الموظفين', onboarding: '{{count}} قيد التعيين', presentToday: 'الحاضرون اليوم',
    lateCount: '{{count}} متأخر', pendingLeave: 'إجازات بانتظار الموافقة', review: 'مراجعة', lastPayroll: 'آخر مسير رواتب', noPayroll: 'لا يوجد مسير بعد',
    byDepartment: 'الموظفون حسب القسم', attendanceToday: 'حضور اليوم', lateArrivals: 'المتأخرون', minLate: 'تأخير {{count}} دقيقة',
    upcomingLeave: 'الإجازات القادمة (30 يومًا)', newHires: 'المعيّنون هذا الشهر', teamSize: 'حجم الفريق', teamToday: 'الفريق اليوم',
    pendingRequests: 'طلباتي المعلّقة', annualLeft: 'رصيد الإجازة السنوية', lastPayslip: 'آخر قسيمة راتب', noPayslip: 'لا توجد قسائم بعد',
  },
  emp: {
    subtitle: 'الملفات الشخصية والبيانات الوظيفية وحالة التوظيف', add: 'إضافة موظف', edit: 'تعديل بيانات الموظف', search: 'ابحث بالاسم أو البريد أو الرقم',
    allDepartments: 'كل الأقسام', allStatuses: 'كل الحالات', name: 'الاسم', no: 'الرقم الوظيفي', department: 'القسم',
    position: 'المسمى الوظيفي', manager: 'المدير المباشر', hireDate: 'تاريخ التعيين', endDate: 'تاريخ انتهاء الخدمة', status: 'الحالة', workEmail: 'بريد العمل',
    firstNameEn: 'الاسم الأول (إنجليزي)', lastNameEn: 'اسم العائلة (إنجليزي)', firstNameAr: 'الاسم الأول (عربي)', lastNameAr: 'اسم العائلة (عربي)',
    phone: 'الجوال', nationalId: 'رقم الهوية / الإقامة', nationality: 'الجنسية', gender: 'الجنس', male: 'ذكر', female: 'أنثى',
    dob: 'تاريخ الميلاد', type: 'نوع التوظيف', schedule: 'جدول العمل', defaultSchedule: 'الجدول الافتراضي للشركة',
    createAccount: 'إنشاء حساب دخول', initialPassword: 'كلمة المرور الأولية', account: 'حساب الدخول', noAccount: 'لا يوجد حساب',
    changeStatus: 'تغيير الحالة', disableWarning: 'سيتم تعطيل حساب الموظف وتسجيل خروجه من كل الأجهزة.',
    tab: { profile: 'الملف الشخصي', team: 'المرؤوسون المباشرون', leave: 'أرصدة الإجازات', salary: 'الراتب' },
  },
  att: {
    today: 'اليوم', shift: 'الدوام {{start}}–{{end}}', dayOff: 'يوم راحة', checkIn: 'تسجيل الحضور', checkOut: 'تسجيل الانصراف',
    done: 'اكتمل · {{hours}} ساعة', presentDays: 'أيام الحضور', lateDays: 'أيام التأخير', absentDays: 'أيام الغياب', leaveDays: 'أيام الإجازة', incomplete: 'غير مكتمل',
    hours: 'الساعات', late: 'التأخير', workDays: 'أيام العمل', ofWorkDays: 'من {{count}} يوم عمل', lateMinutes: 'إجمالي {{count}} دقيقة',
    records: 'السجلات', daily: 'السجل اليومي', report: 'التقرير الإجمالي',
  },
  leave: {
    new: 'طلب إجازة', submit: 'إرسال الطلب', balances: 'أرصدة الإجازات', myRequests: 'طلباتي', type: 'نوع الإجازة',
    reason: 'السبب', decision: 'صاحب القرار', approve: 'موافقة', reject: 'رفض', rejectTitle: 'رفض الطلب', rejectReason: 'سبب الرفض (اختياري)',
    confirmCancel: 'هل تريد إلغاء طلب الإجازة؟', available: 'المتاح: {{count}} يوم', usedPending: 'مستخدم {{used}} · معلّق {{pending}}',
    workingDaysNote: 'تُحتسب أيام العمل في جدولك فقط.', noPending: 'لا توجد طلبات بانتظارك',
    approvalsSubtitle: 'طلبات الإجازة من فريقك',
  },
  payroll: {
    runs: 'مسيرات الرواتب', salaries: 'الرواتب', newRun: 'مسير رواتب جديد', run: 'مسير الرواتب', period: 'الفترة', employees: 'الموظفون',
    totalNet: 'صافي الإجمالي', basic: 'الأساسي', allowances: 'البدلات', deductions: 'الاستقطاعات', gross: 'الإجمالي', net: 'صافي الراتب',
    earnings: 'المستحقات', view: 'عرض', approve: 'اعتماد ونشر', regenerate: 'إعادة الاحتساب', markPaid: 'تحديد كمدفوع',
    confirmApprove: 'اعتماد المسير؟ سيتمكن الموظفون من رؤية قسائمهم.', confirmDelete: 'حذف مسودة المسير؟',
    generate: 'إنشاء', month: 'الشهر', year: 'السنة', runNote: 'تُحتسب القسائم من راتب كل موظف، مع التناسب للمعيّنين والمغادرين خلال الشهر، وخصم الإجازات بدون راتب.',
    salary: 'الراتب', components: 'البدلات والاستقطاعات', allowance: 'بدل', deduction: 'استقطاع', code: 'الرمز',
    nameEn: 'الاسم (إنجليزي)', nameAr: 'الاسم (عربي)', addComponent: 'إضافة بند', notSet: 'غير محدد', noSalary: 'لم يُحدد راتب بعد',
    setSalary: 'تحديد الراتب', payslip: 'قسيمة الراتب',
  },
  org: {
    departments: 'الأقسام', positions: 'المسميات الوظيفية', code: 'الرمز', name: 'الاسم', head: 'رئيس القسم', parent: 'القسم الأعلى',
    nameEn: 'الاسم (إنجليزي)', nameAr: 'الاسم (عربي)', title: 'المسمى', titleEn: 'المسمى (إنجليزي)', titleAr: 'المسمى (عربي)',
    addDept: 'إضافة قسم', editDept: 'تعديل القسم', addPosition: 'إضافة مسمى', editPosition: 'تعديل المسمى',
  },
  settings: {
    leaveTypes: 'أنواع الإجازات', leaveType: 'نوع الإجازة', annualDays: 'الأيام في السنة', paid: 'مدفوعة', requiresAttachment: 'تتطلب مرفقًا',
    schedules: 'جداول العمل', schedule: 'جدول العمل', hours: 'الساعات', workDays: 'أيام العمل', grace: 'السماحية (دقيقة)',
    start: 'البداية', end: 'النهاية', default: 'افتراضي', makeDefault: 'اعتماده كجدول افتراضي للشركة',
  },
  users: {
    subtitle: 'حسابات الدخول وأدوارها', role: 'الدور', active: 'فعّال', inactive: 'معطّل', allRoles: 'كل الأدوار',
    lastLogin: 'آخر دخول', resetPassword: 'كلمة مرور جديدة (اتركها فارغة للإبقاء)', searchEmail: 'ابحث بالبريد',
    sessionNote: 'تغيير الدور أو الحالة أو كلمة المرور يسجّل خروج المستخدم من كل الأجهزة.',
  },
  notif: { markAll: 'تحديد الكل كمقروء', none: 'لا توجد إشعارات جديدة' },
  profile: {
    title: 'حسابي', account: 'الحساب', language: 'اللغة', changePassword: 'تغيير كلمة المرور', current: 'كلمة المرور الحالية',
    new: 'كلمة المرور الجديدة', confirm: 'تأكيد كلمة المرور', mismatch: 'كلمتا المرور غير متطابقتين', passwordChanged: 'تم تغيير كلمة المرور وتسجيل الخروج من الأجهزة الأخرى.',
    passwordRule: '8 أحرف على الأقل، تحتوي على حرف ورقم.',
  },
};
