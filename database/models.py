
from django.db import models


class AuthGroup(models.Model):
    name = models.CharField(unique=True, max_length=150)

    class Meta:
        managed = False
        db_table = 'auth_group'


class AuthGroupPermissions(models.Model):
    id = models.BigAutoField(primary_key=True)
    group = models.ForeignKey(AuthGroup, models.DO_NOTHING)
    permission = models.ForeignKey('AuthPermission', models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'auth_group_permissions'
        unique_together = (('group', 'permission'),)


class AuthPermission(models.Model):
    name = models.CharField(max_length=255)
    content_type = models.ForeignKey('DjangoContentType', models.DO_NOTHING)
    codename = models.CharField(max_length=100)

    class Meta:
        managed = False
        db_table = 'auth_permission'
        unique_together = (('content_type', 'codename'),)


class AuthUser(models.Model):
    password = models.CharField(max_length=128)
    last_login = models.DateTimeField(blank=True, null=True)
    is_superuser = models.BooleanField()
    username = models.CharField(unique=True, max_length=150)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150)
    email = models.CharField(max_length=254)
    is_staff = models.BooleanField()
    is_active = models.BooleanField()
    date_joined = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'auth_user'


class AuthUserGroups(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(AuthUser, models.DO_NOTHING)
    group = models.ForeignKey(AuthGroup, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'auth_user_groups'
        unique_together = (('user', 'group'),)


class AuthUserUserPermissions(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.ForeignKey(AuthUser, models.DO_NOTHING)
    permission = models.ForeignKey(AuthPermission, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'auth_user_user_permissions'
        unique_together = (('user', 'permission'),)


class Degrees(models.Model):
    degree_id = models.AutoField(primary_key=True)
    degree_code = models.CharField(unique=True, max_length=30)
    degree_name = models.CharField(max_length=150)
    level = models.CharField(max_length=10)

    class Meta:
        managed = False
        db_table = 'degrees'


class DjangoAdminLog(models.Model):
    action_time = models.DateTimeField()
    object_id = models.TextField(blank=True, null=True)
    object_repr = models.CharField(max_length=200)
    action_flag = models.SmallIntegerField()
    change_message = models.TextField()
    content_type = models.ForeignKey('DjangoContentType', models.DO_NOTHING, blank=True, null=True)
    user = models.ForeignKey(AuthUser, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'django_admin_log'


class DjangoContentType(models.Model):
    app_label = models.CharField(max_length=100)
    model = models.CharField(max_length=100)

    class Meta:
        managed = False
        db_table = 'django_content_type'
        unique_together = (('app_label', 'model'),)


class DjangoMigrations(models.Model):
    id = models.BigAutoField(primary_key=True)
    app = models.CharField(max_length=255)
    name = models.CharField(max_length=255)
    applied = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'django_migrations'


class DjangoSession(models.Model):
    session_key = models.CharField(primary_key=True, max_length=40)
    session_data = models.TextField()
    expire_date = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'django_session'


class EmailOtps(models.Model):
    email = models.CharField(unique=True, max_length=254)
    otp = models.CharField(max_length=64)
    attempts = models.IntegerField()
    created_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'email_otps'


class Files(models.Model):
    file_id = models.BigAutoField(primary_key=True)
    file_ref = models.TextField(unique=True)
    file_name = models.CharField(max_length=255)
    file_type = models.CharField(max_length=100, blank=True, null=True)
    file_size = models.BigIntegerField(blank=True, null=True)
    uploaded_by_student = models.ForeignKey('Students', models.DO_NOTHING, db_column='uploaded_by_student', blank=True, null=True)
    uploaded_by_tpo = models.ForeignKey('Tpo', models.DO_NOTHING, db_column='uploaded_by_tpo', blank=True, null=True)
    uploaded_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'files'


class JobApplications(models.Model):
    application_id = models.BigAutoField(primary_key=True)
    job = models.ForeignKey('JobPostings', models.DO_NOTHING)
    reg_no = models.ForeignKey('Students', models.DO_NOTHING, db_column='reg_no')
    answers = models.JSONField()
    status = models.CharField(max_length=20)
    current_round = models.IntegerField(blank=True, null=True)
    status_history = models.JSONField()
    completed_updates = models.JSONField()
    edit_allowed = models.BooleanField()
    applied_at = models.DateTimeField()
    updated_at = models.DateTimeField()
    withdrawn_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'job_applications'
        unique_together = (('job', 'reg_no'),)


class JobPostings(models.Model):
    job_id = models.BigAutoField(primary_key=True)
    company_name = models.CharField(max_length=255)
    job_title = models.CharField(max_length=255)
    job_description = models.TextField(blank=True, null=True)
    ctc = models.DecimalField(max_digits=12, decimal_places=2, blank=True, null=True)
    job_details = models.JSONField()
    eligibility_criteria = models.JSONField()
    application_fields = models.JSONField()
    recruitment_timeline = models.JSONField()
    updates = models.JSONField()
    opens_at = models.DateTimeField(blank=True, null=True)
    closes_at = models.DateTimeField(blank=True, null=True)
    status = models.CharField(max_length=20)
    created_by = models.ForeignKey('Tpo', models.DO_NOTHING, db_column='created_by')
    created_at = models.DateTimeField()
    updated_at = models.DateTimeField()
    edit_closes_at = models.DateTimeField(blank=True, null=True)
    edit_allowed = models.BooleanField()

    class Meta:
        managed = False
        db_table = 'job_postings'


class MasterDirectory(models.Model):
    reg_no = models.CharField(primary_key=True, max_length=20)
    first_name = models.CharField(max_length=150)
    last_name = models.CharField(max_length=150, blank=True, null=True)
    email = models.CharField(unique=True, max_length=254)
    degree = models.CharField(max_length=50)
    course = models.CharField(max_length=200, blank=True, null=True)
    specialization = models.CharField(max_length=200, blank=True, null=True)
    joining_year = models.SmallIntegerField()

    class Meta:
        managed = False
        db_table = 'master_directory'


class RegistrationBatch(models.Model):
    batch_year = models.SmallIntegerField(primary_key=True)
    enabled = models.BooleanField(default=False)

    class Meta:
        managed = False
        db_table = "registration_batches"


class Programs(models.Model):
    program_id = models.AutoField(primary_key=True)
    max_semesters = models.SmallIntegerField(default=8)
    degree = models.ForeignKey(Degrees, models.DO_NOTHING)
    specialization = models.CharField(max_length=200, blank=True, null=True)
    mode = models.CharField(max_length=20)
    is_active = models.BooleanField()
    course_name = models.CharField(max_length=200)

    class Meta:
        managed = False
        db_table = 'programs'
        unique_together = (('degree', 'course_name', 'specialization', 'mode'),)


class QualificationDocuments(models.Model):
    pk = models.CompositePrimaryKey('qualification_id', 'file_id')
    qualification = models.ForeignKey('StudentQualifications', models.DB_CASCADE)
    file = models.ForeignKey(Files, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'qualification_documents'


class StudentAcademics(models.Model):
    reg_no = models.OneToOneField('Students', models.DB_CASCADE, db_column='reg_no', primary_key=True)
    program = models.ForeignKey(Programs, models.DO_NOTHING, blank=True, null=True)
    admission_year = models.SmallIntegerField(blank=True, null=True)
    graduation_year = models.SmallIntegerField(blank=True, null=True)
    cgpa = models.DecimalField(max_digits=4, decimal_places=2, blank=True, null=True)
    calculated_cgpa = models.DecimalField(max_digits=4, decimal_places=2, null=True)
    official_cgpa = models.DecimalField(max_digits=4, decimal_places=2, null=True)
    active_backlogs = models.IntegerField(blank=True, null=True)
    total_backlogs = models.IntegerField(blank=True, null=True)
    lateral_entry = models.BooleanField(blank=True, null=True)
    education_gap_years = models.SmallIntegerField(blank=True, null=True)
    profile_verified = models.SmallIntegerField()
    verified_at = models.DateTimeField(blank=True, null=True)

    @property
    def effective_verification(self):
        return int(self.profile_verified == 1 and self.cgpa is not None)

    class Meta:
        managed = False
        db_table = 'student_academics'


class StudentPersonal(models.Model):
    reg_no = models.OneToOneField('Students', models.DB_CASCADE, db_column='reg_no', primary_key=True)
    personal_email = models.CharField(max_length=254, blank=True, null=True)
    phone_no = models.CharField(max_length=15, blank=True, null=True)
    whatsapp_no = models.CharField(max_length=15, blank=True, null=True)
    date_of_birth = models.DateField(blank=True, null=True)
    gender = models.CharField(max_length=20, blank=True, null=True)
    aadhaar_no = models.TextField(blank=True, null=True)
    pan_no = models.TextField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'student_personal'


class StudentPlacements(models.Model):
    placement_id = models.BigAutoField(primary_key=True)
    reg_no = models.CharField(max_length=10)

    job = models.ForeignKey(
        JobPostings,
        models.DO_NOTHING,
        db_constraint=False
    )

    ctc = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        blank=True,
        null=True
    )

    stipend = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        blank=True,
        null=True
    )

    placement_details = models.JSONField()
    placed_at = models.DateTimeField()
    updated_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'student_placements'
        unique_together = (('job', 'reg_no'),)


class StudentQualifications(models.Model):
    qualification_id = models.BigAutoField(primary_key=True)
    reg_no = models.ForeignKey('Students', models.DB_CASCADE, db_column='reg_no')
    qualification_type = models.CharField(max_length=30)
    qualification_title = models.CharField(max_length=150, blank=True, null=True)
    institution_name = models.CharField(max_length=200, blank=True, null=True)
    board_or_university = models.CharField(max_length=200, blank=True, null=True)
    admission_year = models.SmallIntegerField(blank=True, null=True)
    passing_year = models.SmallIntegerField(blank=True, null=True)
    percentage = models.DecimalField(max_digits=5, decimal_places=2, blank=True, null=True)
    cgpa = models.DecimalField(max_digits=5, decimal_places=2, blank=True, null=True)
    cgpa_scale = models.DecimalField(max_digits=5, decimal_places=2, blank=True, null=True)
    verified = models.SmallIntegerField()
    updated_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'student_qualifications'
        constraints = [
            models.UniqueConstraint(
                fields=("reg_no", "qualification_type"),
                condition=models.Q(qualification_type__in=["CLASS_10", "CLASS_12"]),
                name="idx_qualifications_unique_school",
            ),
        ]


class StudentResumes(models.Model):
    pk = models.CompositePrimaryKey('reg_no', 'file_id')
    reg_no = models.ForeignKey('Students', models.DB_CASCADE, db_column='reg_no')
    file = models.ForeignKey(Files, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'student_resumes'


class SemesterSetting(models.Model):
    pk = models.CompositePrimaryKey("batch_year", "program", "semester")
    batch_year = models.SmallIntegerField()
    program = models.ForeignKey(Programs, models.PROTECT)
    semester = models.SmallIntegerField()
    credits = models.DecimalField(max_digits=6, decimal_places=2)
    enabled = models.BooleanField(default=False)

    class Meta:
        managed = False
        db_table = "semester_settings"


class StudentSemesterResults(models.Model):
    pk = models.CompositePrimaryKey('reg_no', 'semester')
    reg_no = models.ForeignKey(StudentAcademics, models.DB_CASCADE, db_column='reg_no')
    semester = models.SmallIntegerField()
    sgpa = models.DecimalField(max_digits=4, decimal_places=2, blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'student_semester_results'


class Students(models.Model):
    reg_no = models.CharField(primary_key=True, max_length=10)
    name = models.CharField(max_length=150, blank=True, null=True)
    email = models.CharField(unique=True, max_length=254)
    password = models.CharField(max_length=255)
    is_active = models.BooleanField()
    last_login = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'students'


class Tpo(models.Model):
    tpo_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=150)
    email = models.CharField(unique=True, max_length=254)
    password = models.CharField(max_length=255)
    role = models.CharField(max_length=10, null=True)
    password_change_required = models.BooleanField(default=False)

    class Meta:
        managed = False
        db_table = 'tpo'


class Notifications(models.Model):

    notification_id = models.BigAutoField(primary_key=True)

    type = models.CharField(max_length=20)

    title = models.CharField(max_length=255)

    message = models.TextField()

    recipients = models.JSONField()

    created_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = "notifications"

class ProfileCorrectionRequests(models.Model):

    request_id = models.BigAutoField(primary_key=True)

    reg_no = models.ForeignKey(
        Students,
        models.DO_NOTHING,
        db_column="reg_no"
    )

    reason = models.TextField()
    requested_changes = models.JSONField(default=dict)
    status = models.CharField(max_length=10)
    created_at = models.DateTimeField()
    resolved_at = models.DateTimeField(blank=True, null=True)

    resolved_by = models.ForeignKey(
        Tpo,
        models.DO_NOTHING,
        db_column="resolved_by",
        blank=True,
        null=True
    )

    remark = models.TextField(blank=True, null=True)
    resolution = models.JSONField(default=dict)

    class Meta:
        managed = False
        db_table = "profile_correction_requests"
