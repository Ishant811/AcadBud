from app.models.program import Program
from app.models.subject import Subject
from app.models.unit import Unit
from app.models.topic import Topic
from app.models.question import Question
from app.models.exam_paper import ExamPaper, ExamPaperEntry
from app.models.user import User
from app.models.progress import Progress
from app.models.deadline import Deadline
from app.models.deadline_status import DeadlineStatus

from app.models.college import College
from app.models.university import University
from app.models.cohort import Cohort
from app.models.semester_offering import SemesterOffering
from app.models.class_membership import ClassMembership
from app.models.faculty_assignment import FacultyAssignment
from app.models.platform_admin import PlatformAdmin
from app.models.legacy_program_mapping import LegacyProgramMapping
from app.models.syllabus_version import SyllabusVersion
from app.models.syllabus_version_subject import SyllabusVersionSubject
from app.models.syllabus_version_unit import SyllabusVersionUnit
from app.models.syllabus_version_topic import SyllabusVersionTopic
from app.models.college_syllabus_selection import CollegeSyllabusSelection
from app.models.college_subject_override import CollegeSubjectOverride
from app.models.college_unit_override import CollegeUnitOverride
from app.models.college_topic_override import CollegeTopicOverride
from app.models.announcement import Announcement
from app.models.deadline_approval import DeadlineApproval
from app.models.notification import Notification
from app.models.bookmark import Bookmark
from app.models.study_plan_item import StudyPlanItem
from app.models.ai_usage_record import AIUsageRecord
from app.models.pdf_import_job import PDFImportJob
from app.models.audit_event import AuditEvent
from app.models.ai_cache_entry import AICacheEntry
from app.models.onboarding_invitation import OnboardingInvitation
from app.models.student_study_profile import StudentStudyProfile
from app.models.cohort_access_request import CohortAccessRequest
from app.models.question_bank_contributor import QuestionBankContributor
from app.models.app_setting import AppSetting
from app.models.beta_access_request import BetaAccessRequest

from app.models.auth_identity import AuthIdentity

from app.models.rate_limit_bucket import RateLimitBucket
from app.models.blocked_email_domain import BlockedEmailDomain

from app.models.college_admin_grant import CollegeAdminGrant
from app.models.practice_attempt import PracticeAttempt
from app.models.quiz_attempt import QuizAttempt, QuizAttemptQuestion

from app.models.revision_schedule import RevisionSchedule
from app.models.classroom_assessment import ClassroomAssessment

from app.models.student_subject_enrollment import StudentSubjectEnrollment
from app.models.flashcard import Flashcard, FlashcardReview
from app.models.preferences import UserPreferences, CollegePreferences
from app.models.auth_session import AuthSession, AccountSecurityState

from app.models.curriculum_package import CurriculumPackage
from app.models.account_deletion_case import AccountDeletionCase

# Register once, after the model registry is complete. Every explicit audit
# writer (HTTP handlers, services and scripts) uses the same safe boundary.
from app.services.audit import install_audit_hooks
install_audit_hooks()
