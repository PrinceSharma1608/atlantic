# This is an auto-generated Django model module.
# You'll have to do the following manually to clean this up:
#   * Rearrange models' order
#   * Make sure each model has one field with primary_key=True
#   * Make sure each ForeignKey and OneToOneField has `on_delete` set to the desired behavior
#   * Remove `managed = False` lines if you wish to allow Django to create, modify, and delete the table
# Feel free to rename the models, but don't rename db_table values or field names.
from django.db import models


class Degrees(models.Model):
    degree_id = models.AutoField(primary_key=True)
    degree_code = models.CharField(unique=True, max_length=30)
    degree_name = models.CharField(max_length=150)
    level = models.CharField(max_length=10)

    class Meta:
        managed = False
        db_table = 'degrees'


class Programs(models.Model):
    program_id = models.AutoField(primary_key=True)
    degree = models.ForeignKey(Degrees, models.DO_NOTHING)
    specialization = models.CharField(max_length=200, blank=True, null=True)
    mode = models.CharField(max_length=20)
    is_active = models.BooleanField()
    course_name = models.CharField(max_length=200)

    class Meta:
        managed = False
        db_table = 'programs'
        unique_together = (('degree', 'course_name', 'specialization', 'mode'),)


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


class StudentPersonal(models.Model):
    reg_no = models.OneToOneField(Students, models.DB_CASCADE, db_column='reg_no', primary_key=True)
    personal_email = models.CharField(max_length=254, blank=True, null=True)
    phone_no = models.CharField(max_length=15, blank=True, null=True)
    whatsapp_no = models.CharField(max_length=15, blank=True, null=True)
    date_of_birth = models.DateField(blank=True, null=True)
    gender = models.CharField(max_length=20, blank=True, null=True)
    aadhaar_no = models.CharField(max_length=12, blank=True, null=True)
    pan_no = models.CharField(max_length=10, blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'student_personal'


class StudentAcademics(models.Model):
    reg_no = models.OneToOneField(Students, models.DB_CASCADE, db_column='reg_no', primary_key=True)
    program = models.ForeignKey(Programs, models.DO_NOTHING, blank=True, null=True)
    admission_year = models.SmallIntegerField(blank=True, null=True)
    graduation_year = models.SmallIntegerField(blank=True, null=True)
    cgpa = models.DecimalField(max_digits=4, decimal_places=2, blank=True, null=True)
    active_backlogs = models.IntegerField()
    total_backlogs = models.IntegerField()
    lateral_entry = models.BooleanField()
    education_gap_years = models.SmallIntegerField()
    profile_verified = models.SmallIntegerField()
    verified_at = models.DateTimeField(blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'student_academics'


class StudentSemesterResults(models.Model):
    pk = models.CompositePrimaryKey('reg_no', 'semester')
    reg_no = models.ForeignKey(StudentAcademics, models.DB_CASCADE, db_column='reg_no')
    semester = models.SmallIntegerField()
    sgpa = models.DecimalField(max_digits=4, decimal_places=2, blank=True, null=True)

    class Meta:
        managed = False
        db_table = 'student_semester_results'


class StudentQualifications(models.Model):
    qualification_id = models.BigAutoField(primary_key=True)
    reg_no = models.ForeignKey(Students, models.DB_CASCADE, db_column='reg_no')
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
        unique_together = (('reg_no', 'qualification_type'),)


class Tpo(models.Model):
    tpo_id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=150)
    email = models.CharField(unique=True, max_length=254)
    password = models.CharField(max_length=255)

    class Meta:
        managed = False
        db_table = 'tpo'


class EmailOtps(models.Model):
    email = models.CharField(unique=True, max_length=254)
    otp = models.CharField(max_length=7)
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
    uploaded_by_student = models.ForeignKey(Students, models.DO_NOTHING, db_column='uploaded_by_student', blank=True, null=True)
    uploaded_by_tpo = models.ForeignKey(Tpo, models.DO_NOTHING, db_column='uploaded_by_tpo', blank=True, null=True)
    uploaded_at = models.DateTimeField()

    class Meta:
        managed = False
        db_table = 'files'


class QualificationDocuments(models.Model):
    pk = models.CompositePrimaryKey('qualification_id', 'file_id')
    qualification = models.ForeignKey(StudentQualifications, models.DB_CASCADE)
    file = models.ForeignKey(Files, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'qualification_documents'


class StudentResumes(models.Model):
    pk = models.CompositePrimaryKey('reg_no', 'file_id')
    reg_no = models.ForeignKey(Students, models.DB_CASCADE, db_column='reg_no')
    file = models.ForeignKey(Files, models.DO_NOTHING)

    class Meta:
        managed = False
        db_table = 'student_resumes'
