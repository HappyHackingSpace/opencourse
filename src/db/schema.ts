import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  real,
  uniqueIndex,
  index,
  primaryKey,
  blob,
} from "drizzle-orm/sqlite-core";

const id = () => integer("id").primaryKey({ autoIncrement: true });
const createdAt = () =>
  integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`);

export const directorates = sqliteTable("directorates", {
  id: id(),
  code: text("code").notNull().unique(),
  nameTr: text("name_tr").notNull(),
  nameKmr: text("name_kmr"),
  nameZza: text("name_zza"),
  shortTr: text("short_tr"),
  shortKmr: text("short_kmr"),
  shortZza: text("short_zza"),
  aboutTr: text("about_tr"),
  aboutKmr: text("about_kmr"),
  aboutZza: text("about_zza"),
  /** JSON: [{ icon, titleTr, titleKmr, titleZza, textTr, ... }] service tiles on the directorate page */
  services: text("services", { mode: "json" }).$type<ServiceTile[]>().default([]),
  phone: text("phone"),
  color: text("color"),
  responsibleUserId: integer("responsible_user_id"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export type ServiceTile = {
  icon: string;
  titleTr: string;
  titleKmr?: string;
  titleZza?: string;
  textTr?: string;
  textKmr?: string;
  textZza?: string;
};

export const centers = sqliteTable("centers", {
  id: id(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  directorateId: integer("directorate_id").references(() => directorates.id),
  address: text("address"),
  neighborhood: text("neighborhood"),
  lat: real("lat"),
  lng: real("lng"),
  phone: text("phone"),
  openHours: text("open_hours"),
  accessibilityNote: text("accessibility_note"),
  /** Non-course services offered at the center (library, play room, ...) */
  services: text("services", { mode: "json" }).$type<string[]>().default([]),
  /** Optional icon and accent for the center's page; fall back to its directorate's colour. */
  icon: text("icon"),
  color: text("color"),
  note: text("note"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const categories = sqliteTable("categories", {
  id: id(),
  slug: text("slug").notNull().unique(),
  nameTr: text("name_tr").notNull(),
  nameKmr: text("name_kmr"),
  nameZza: text("name_zza"),
  icon: text("icon").notNull().default("sparkles"),
  /** Accent colour for the branch's pages and cards; must keep AA contrast against white. */
  color: text("color").notNull().default("#2f6b3a"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export type Gender = "K" | "E";
export type GenderRule = "K" | "E" | "mixed";

export const courses = sqliteTable(
  "courses",
  {
    id: id(),
    directorateId: integer("directorate_id")
      .notNull()
      .references(() => directorates.id),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    nameTr: text("name_tr").notNull(),
    nameKmr: text("name_kmr"),
    nameZza: text("name_zza"),
    descTr: text("desc_tr"),
    descKmr: text("desc_kmr"),
    descZza: text("desc_zza"),
    requirementsTr: text("requirements_tr"),
    requirementsKmr: text("requirements_kmr"),
    requirementsZza: text("requirements_zza"),
    certificateType: text("certificate_type").default("Katılım belgesi"),
    ageMin: integer("age_min"),
    ageMax: integer("age_max"),
    gender: text("gender").$type<GenderRule>().notNull().default("mixed"),
    /** Free-text education requirement; when set the applicant must confirm it. */
    educationReq: text("education_req"),
    absenceLimit: integer("absence_limit").notNull().default(4),
    /** Optional per-course icon and accent; fall back to the category's. */
    icon: text("icon"),
    color: text("color"),
    published: integer("published", { mode: "boolean" }).notNull().default(true),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("courses_dir_idx").on(t.directorateId)],
);

export const terms = sqliteTable("terms", {
  id: id(),
  name: text("name").notNull(),
  applyOpensAt: integer("apply_opens_at", { mode: "timestamp" }).notNull(),
  applyClosesAt: integer("apply_closes_at", { mode: "timestamp" }).notNull(),
  /** ISO date (YYYY-MM-DD). Age rules are evaluated on this date. */
  classesStart: text("classes_start").notNull(),
  classesEnd: text("classes_end").notNull(),
  maxCoursesPerPerson: integer("max_courses_per_person").notNull().default(2),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const instructors = sqliteTable("instructors", {
  id: id(),
  fullName: text("full_name").notNull(),
  branches: text("branches"),
  directorateId: integer("directorate_id")
    .notNull()
    .references(() => directorates.id),
  phone: text("phone"),
  showOnSite: integer("show_on_site", { mode: "boolean" }).notNull().default(true),
  photoConsent: integer("photo_consent", { mode: "boolean" }).notNull().default(false),
  photoUrl: text("photo_url"),
});

export type PlacementMethod = "queue" | "lottery";

export const groups = sqliteTable(
  "groups",
  {
    id: id(),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id),
    termId: integer("term_id")
      .notNull()
      .references(() => terms.id),
    centerId: integer("center_id").references(() => centers.id),
    label: text("label"),
    /** ISO weekdays, 1 = Monday ... 7 = Sunday */
    days: text("days", { mode: "json" }).$type<number[]>().notNull().default([]),
    /** Shown when exact days are unknown, e.g. "haftada 4 gün" */
    daysNote: text("days_note"),
    startTime: text("start_time"),
    endTime: text("end_time"),
    ageMin: integer("age_min"),
    ageMax: integer("age_max"),
    gender: text("gender").$type<GenderRule>(),
    capacity: integer("capacity"),
    waitlistLimit: integer("waitlist_limit").notNull().default(10),
    placementMethod: text("placement_method")
      .$type<PlacementMethod>()
      .notNull()
      .default("queue"),
    confirmHours: integer("confirm_hours").notNull().default(48),
    published: integer("published", { mode: "boolean" }).notNull().default(true),
    lotteryDrawnAt: integer("lottery_drawn_at", { mode: "timestamp" }),
    lotteryDrawnBy: integer("lottery_drawn_by"),
    lotterySeed: text("lottery_seed"),
    note: text("note"),
  },
  (t) => [index("groups_course_idx").on(t.courseId), index("groups_term_idx").on(t.termId)],
);

export const groupInstructors = sqliteTable(
  "group_instructors",
  {
    groupId: integer("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    instructorId: integer("instructor_id")
      .notNull()
      .references(() => instructors.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.instructorId] })],
);

export const persons = sqliteTable(
  "persons",
  {
    id: id(),
    /** Null for people without a Turkish ID number; staff registers them at the desk. */
    tckn: text("tckn").unique(),
    foreignIdNo: text("foreign_id_no"),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    birthDate: text("birth_date"),
    gender: text("gender").$type<Gender>(),
    phone: text("phone"),
    phoneVerifiedAt: integer("phone_verified_at", { mode: "timestamp" }),
    email: text("email"),
    neighborhood: text("neighborhood"),
    address: text("address"),
    createdAt: createdAt(),
  },
  (t) => [index("persons_phone_idx").on(t.phone)],
);

export const guardianships = sqliteTable(
  "guardianships",
  {
    id: id(),
    guardianId: integer("guardian_id")
      .notNull()
      .references(() => persons.id),
    childId: integer("child_id")
      .notNull()
      .references(() => persons.id),
    relation: text("relation").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("guardianship_uq").on(t.guardianId, t.childId)],
);

export type ApplicationStatus =
  | "pending" // ön kayıt (lottery groups before the draw)
  | "principal" // asil
  | "waitlist" // yedek
  | "invited" // davet edildi
  | "enrolled" // kesin kayıt
  | "cancelled" // iptal
  | "rejected"; // red

export const ACTIVE_STATUSES: ApplicationStatus[] = [
  "pending",
  "principal",
  "waitlist",
  "invited",
  "enrolled",
];
export const SEAT_STATUSES: ApplicationStatus[] = ["principal", "invited", "enrolled"];

export const applications = sqliteTable(
  "applications",
  {
    id: id(),
    number: text("number").notNull().unique(),
    personId: integer("person_id")
      .notNull()
      .references(() => persons.id),
    groupId: integer("group_id")
      .notNull()
      .references(() => groups.id),
    channel: text("channel").$type<"online" | "desk">().notNull(),
    enteredBy: integer("entered_by"),
    status: text("status").$type<ApplicationStatus>().notNull(),
    /** Waitlist position (1 = next in line). Null when not on the waitlist. */
    queueNo: integer("queue_no"),
    lotteryRank: integer("lottery_rank"),
    /** Phone that receives SMS: the guardian's phone for minors. */
    contactPhone: text("contact_phone").notNull(),
    phoneVerified: integer("phone_verified", { mode: "boolean" }).notNull().default(false),
    idSeen: integer("id_seen", { mode: "boolean" }).notNull().default(false),
    guardianId: integer("guardian_id").references(() => persons.id),
    healthDeclared: integer("health_declared", { mode: "boolean" }).notNull().default(false),
    /** Conditions the applicant chose to tell us about (e.g. asthma). Health data: show only to staff of the group. */
    healthNote: text("health_note"),
    /** Someone to call in an emergency, asked of adults when a rule requires it; minors give a guardian instead. */
    emergencyName: text("emergency_name"),
    emergencyRelation: text("emergency_relation"),
    emergencyPhone: text("emergency_phone"),
    educationConfirmed: integer("education_confirmed", { mode: "boolean" })
      .notNull()
      .default(false),
    invitedAt: integer("invited_at", { mode: "timestamp" }),
    inviteExpiresAt: integer("invite_expires_at", { mode: "timestamp" }),
    cancelReason: text("cancel_reason"),
    cancelledAt: integer("cancelled_at", { mode: "timestamp" }),
    cancelledBy: integer("cancelled_by"),
    createdAt: createdAt(),
  },
  (t) => [
    index("applications_group_idx").on(t.groupId, t.status),
    index("applications_person_idx").on(t.personId),
    index("applications_phone_idx").on(t.contactPhone),
  ],
);

export const applicationDocuments = sqliteTable(
  "application_documents",
  {
    id: id(),
    applicationId: integer("application_id")
      .notNull()
      .references(() => applications.id, { onDelete: "cascade" }),
    /** Original file name, shown to staff only. */
    name: text("name").notNull(),
    type: text("type").notNull(),
    size: integer("size").notNull(),
    /** Kept in the database rather than on disk so the backup and the transaction cover it. */
    content: blob("content", { mode: "buffer" }).notNull(),
    uploadedBy: integer("uploaded_by"),
    createdAt: createdAt(),
  },
  (t) => [index("application_documents_app_idx").on(t.applicationId)],
);

export type RequirementKind = "health" | "contact" | "documents";
export type RequirementLevel = "optional" | "required";
export type RuleScope = "all" | "directorate" | "category" | "center" | "course";

/** What an application must include, attached to everything or to one directorate, category, centre or course. */
export const requirementRules = sqliteTable("requirement_rules", {
  id: id(),
  kind: text("kind").$type<RequirementKind>().notNull(),
  level: text("level").$type<RequirementLevel>().notNull(),
  scope: text("scope").$type<RuleScope>().notNull(),
  scopeId: integer("scope_id"),
  /** Health: the declaration the applicant accepts. Documents: which documents to bring. */
  textTr: text("text_tr"),
  textKmr: text("text_kmr"),
  textZza: text("text_zza"),
  createdAt: createdAt(),
});

export type EnrollmentStatus = "active" | "completed" | "dropped" | "removed";

export const enrollments = sqliteTable("enrollments", {
  id: id(),
  applicationId: integer("application_id")
    .notNull()
    .unique()
    .references(() => applications.id),
  enrolledAt: integer("enrolled_at", { mode: "timestamp" }).notNull(),
  approvedBy: integer("approved_by"),
  status: text("status").$type<EnrollmentStatus>().notNull().default("active"),
  exitReason: text("exit_reason"),
  absenceWarnedAt: integer("absence_warned_at", { mode: "timestamp" }),
});

export type AttendanceStatus = "present" | "absent" | "excused";

export const attendance = sqliteTable(
  "attendance",
  {
    id: id(),
    groupId: integer("group_id")
      .notNull()
      .references(() => groups.id),
    lessonDate: text("lesson_date").notNull(),
    personId: integer("person_id")
      .notNull()
      .references(() => persons.id),
    status: text("status").$type<AttendanceStatus>().notNull(),
    takenBy: integer("taken_by"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("attendance_uq").on(t.groupId, t.lessonDate, t.personId)],
);

export const consents = sqliteTable("consents", {
  id: id(),
  personId: integer("person_id")
    .notNull()
    .references(() => persons.id),
  applicationId: integer("application_id").references(() => applications.id),
  privacyAck: integer("privacy_ack", { mode: "boolean" }).notNull(),
  photoVideo: integer("photo_video", { mode: "boolean" }).notNull(),
  smsAnnouncements: integer("sms_announcements", { mode: "boolean" }).notNull(),
  channel: text("channel").$type<"online" | "desk">().notNull(),
  createdAt: createdAt(),
});

export type SmsStatus = "queued" | "sent" | "delivered" | "failed" | "cancelled";

export const smsBatches = sqliteTable("sms_batches", {
  id: id(),
  directorateId: integer("directorate_id").references(() => directorates.id),
  createdBy: integer("created_by"),
  approvedBy: integer("approved_by"),
  templateKey: text("template_key"),
  targetDesc: text("target_desc").notNull(),
  body: text("body").notNull(),
  recipientCount: integer("recipient_count").notNull(),
  status: text("status")
    .$type<"awaiting_approval" | "scheduled" | "sent" | "rejected">()
    .notNull(),
  scheduledAt: integer("scheduled_at", { mode: "timestamp" }),
  createdAt: createdAt(),
});

export const smsMessages = sqliteTable(
  "sms_messages",
  {
    id: id(),
    batchId: integer("batch_id").references(() => smsBatches.id),
    kind: text("kind").$type<"otp" | "transactional" | "bulk" | "test">().notNull(),
    templateKey: text("template_key"),
    directorateId: integer("directorate_id"),
    personId: integer("person_id"),
    applicationId: integer("application_id"),
    phone: text("phone").notNull(),
    body: text("body").notNull(),
    chars: integer("chars").notNull(),
    segments: integer("segments").notNull(),
    senderUserId: integer("sender_user_id"),
    status: text("status").$type<SmsStatus>().notNull().default("queued"),
    providerRef: text("provider_ref"),
    error: text("error"),
    scheduledAt: integer("scheduled_at", { mode: "timestamp" }),
    sentAt: integer("sent_at", { mode: "timestamp" }),
    createdAt: createdAt(),
  },
  (t) => [index("sms_person_idx").on(t.personId), index("sms_phone_idx").on(t.phone)],
);

export const smsTemplates = sqliteTable(
  "sms_templates",
  {
    id: id(),
    key: text("key").notNull(),
    /** Null = system default; a directorate may override it. */
    directorateId: integer("directorate_id").references(() => directorates.id),
    name: text("name").notNull(),
    body: text("body").notNull(),
  },
  (t) => [uniqueIndex("sms_template_uq").on(t.key, t.directorateId)],
);

export const otpCodes = sqliteTable(
  "otp_codes",
  {
    id: id(),
    phone: text("phone").notNull(),
    purpose: text("purpose").$type<"apply" | "lookup" | "staff_login" | "desk">().notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    consumedAt: integer("consumed_at", { mode: "timestamp" }),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("otp_phone_idx").on(t.phone, t.purpose)],
);

export const certificates = sqliteTable("certificates", {
  id: id(),
  enrollmentId: integer("enrollment_id")
    .notNull()
    .unique()
    .references(() => enrollments.id),
  personId: integer("person_id")
    .notNull()
    .references(() => persons.id),
  courseId: integer("course_id")
    .notNull()
    .references(() => courses.id),
  type: text("type").notNull(),
  number: text("number").notNull().unique(),
  verifyCode: text("verify_code").notNull().unique(),
  issuedBy: integer("issued_by"),
  issuedAt: integer("issued_at", { mode: "timestamp" }).notNull(),
});

export type Role = "admin" | "manager" | "staff" | "instructor" | "executive";

export const users = sqliteTable("users", {
  id: id(),
  username: text("username").notNull().unique(),
  fullName: text("full_name").notNull(),
  role: text("role").$type<Role>().notNull(),
  directorateId: integer("directorate_id").references(() => directorates.id),
  instructorId: integer("instructor_id").references(() => instructors.id),
  /** Phone for the second login factor. */
  phone: text("phone"),
  passwordHash: text("password_hash").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  lastLoginAt: integer("last_login_at", { mode: "timestamp" }),
  createdAt: createdAt(),
});

export const sessions = sqliteTable("sessions", {
  /** sha256 of the cookie token; the raw token never touches the database. */
  id: text("id").primaryKey(),
  kind: text("kind").$type<"staff" | "staff_2fa" | "citizen">().notNull(),
  userId: integer("user_id").references(() => users.id),
  phone: text("phone"),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: createdAt(),
});

export const auditLog = sqliteTable(
  "audit_log",
  {
    id: id(),
    userId: integer("user_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    oldValue: text("old_value"),
    newValue: text("new_value"),
    ip: text("ip"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_entity_idx").on(t.entity, t.entityId)],
);

export const announcements = sqliteTable("announcements", {
  id: id(),
  directorateId: integer("directorate_id").references(() => directorates.id),
  kind: text("kind").$type<"announcement" | "event">().notNull(),
  titleTr: text("title_tr").notNull(),
  titleKmr: text("title_kmr"),
  titleZza: text("title_zza"),
  bodyTr: text("body_tr").notNull(),
  bodyKmr: text("body_kmr"),
  bodyZza: text("body_zza"),
  /** Event or announcement date, ISO */
  date: text("date").notNull(),
  location: text("location"),
  published: integer("published", { mode: "boolean" }).notNull().default(true),
  createdBy: integer("created_by"),
  createdAt: createdAt(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
});
