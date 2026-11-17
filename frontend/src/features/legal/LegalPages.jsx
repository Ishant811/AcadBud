import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, FileText } from "lucide-react";

const env = import.meta.env || {};
const LEGAL_VERSION = "2026-11-15";
const OPERATOR = "AcadBud";
const CONTACT =
  String(env.VITE_SUPPORT_EMAIL || "").trim() || "support@acadbud.in";

export function LegalLinks({ className = "" }) {
  return (
    <nav
      className={`ab-legal-links ${className}`}
      aria-label="Legal information"
    >
      <Link to="/terms">Terms & Conditions</Link>
      <Link to="/privacy">Privacy Policy</Link>
    </nav>
  );
}

const TERMS = [
  {
    id: "service",
    title: "1. The service",
    paragraphs: [
      "These Terms & Conditions govern your use of the service operated under the name AcadBud. References to we, us and our mean AcadBud. By using the service, you agree to these terms. If you do not agree, do not use the service.",
      "AcadBud brings together course catalogues, syllabus progress, question practice, quizzes, study planning and authorised class workspaces. It is a learning aid. Unless an institution explicitly authorises and identifies an affiliation, AcadBud is not its official academic portal.",
      "Check official syllabi, exam schedules, notices and assessment requirements with your institution. Features and available content may vary by course, membership and service configuration.",
    ],
  },
  {
    id: "accounts",
    title: "2. Your account and access",
    paragraphs: [
      "Use accurate account information and protect your sign-in credentials. Do not share accounts, impersonate someone else, or use another person's access.",
      "Selecting a college or cohort personalises your study context. It does not grant private class access. Institution and teaching privileges require the appropriate approved grants. Administrators may correct or revoke access when it is inappropriate or no longer authorised.",
      "Security controls can end AcadBud sessions. Authentication-provider sessions and credentials may also be subject to the provider's own settings. Email verification is available only through a correctly configured verification-capable sign-in flow; a legacy account alone does not establish email ownership.",
    ],
  },
  {
    id: "conduct",
    title: "3. Acceptable use",
    paragraphs: [
      "Use AcadBud lawfully and follow your institution's academic-integrity rules. Do not use it to facilitate prohibited exam assistance, harassment, fraud, unauthorised access, malware distribution, or disruption of the service.",
      "Do not attempt to bypass permissions, extract private class material, misuse invitations, harvest other users' data, or overload the service. Security and anti-abuse controls may limit or reject requests.",
    ],
  },
  {
    id: "content",
    title: "4. Materials you submit",
    paragraphs: [
      "Only upload or submit material you are entitled to use and share. You remain responsible for its legality, accuracy and suitability. Do not upload identity documents, confidential records or unnecessary personal information.",
      "You retain any rights you hold in your own material. Operating the features you request requires hosting, displaying and processing that material, including through configured service providers. This does not make AcadBud the owner of your work or grant you rights in someone else's papers, images or learning material.",
      "Some question images are served through accessible storage URLs. Do not treat an image URL as a private document vault. PDF imports, private study data and class content have different access paths and controls.",
    ],
  },
  {
    id: "ai",
    title: "5. AI-assisted features",
    paragraphs: [
      "AI features can generate inaccurate, incomplete or unsuitable output. Check explanations and answers against reliable sources. Generated output is not a guarantee of correctness, grades or exam results.",
      "Where the interface requests permission to process material with AI, read that notice before continuing. Supplied material and selected course context may be sent to the configured AI provider. Avoid including sensitive or confidential information.",
    ],
  },
  {
    id: "availability",
    title: "6. Availability and changes",
    paragraphs: [
      "AcadBud is being developed and may experience bugs, interruptions or changes in functionality. Save important work independently and use the available backup tools where appropriate.",
      "The service may restrict access to investigate misuse or protect users and systems. This notice does not remove rights or remedies that applicable law gives you.",
    ],
  },
  {
    id: "students",
    title: "7. Student users and younger learners",
    paragraphs: [
      "AcadBud supports student learning, particularly college-level courses. Use of the service must meet any age and consent requirements that apply to you.",
      "Where the law requires a parent or guardian to authorise use or personal-data processing, that requirement applies to your use of AcadBud. Contact us before creating an account for a child who requires such authorisation. Institution membership does not replace any legally required consent.",
    ],
  },
  {
    id: "contact",
    title: "8. Questions and policy updates",
    paragraphs: [
      "You can request account deletion or raise account, content and privacy questions using the contact address below. We may verify account ownership before acting. The Privacy Policy explains our data handling and retention after account deletion. We will update the effective date when these terms change and communicate material changes where required.",
    ],
  },
];

const PRIVACY = [
  {
    id: "operator",
    title: "1. Who is responsible",
    paragraphs: [
      "AcadBud operates this service and is responsible for the personal information handled through it. In this policy, we, us and our refer to AcadBud. Contact us using the address below with privacy or account requests.",
      "This notice describes data handled by the application. Hosting, authentication, email and AI providers may also process information under their own terms and privacy policies.",
    ],
  },
  {
    id: "information",
    title: "2. Information handled by AcadBud",
    paragraphs: [
      "Account and academic information can include your name, email, college, cohort, semester, approved memberships, teaching assignments, invitations and access requests. Legacy authentication stores password hashes; provider authentication uses the configured authentication provider.",
      "Study records can include topic progress, saved-question references, plans and personal plan notes, quiz or practice responses, revision and flashcard records, and submitted learning material.",
      "Operational information can include AI usage/cache records, import status, in-app notifications, administrative audit history, rate-limit counters and account-session records. The application session tracker stores a coarse browser/device label, timestamps and session identifiers; it does not store raw access tokens, refresh tokens, IP addresses or full user-agent strings in its session tables.",
      "Hosting, authentication and anti-abuse providers may process network or device information independently. Ordinary server logs and provider records can have different contents and lifecycles from the application session tracker.",
    ],
  },
  {
    id: "purposes",
    title: "3. Why information is used",
    paragraphs: [
      "Information is used to create and secure accounts, personalise course views, maintain study records, deliver requested learning features, enforce class permissions, process requests and imports, operate notifications, investigate misuse and maintain the service.",
      "Administrative grants, publication actions and account-security events can be recorded for accountability. This is separate from personal study records. Optional inbox settings hide specified notification categories without deleting their records.",
    ],
  },
  {
    id: "providers",
    title: "4. Service providers and AI processing",
    paragraphs: [
      "Depending on deployment, Supabase provides authentication, database and/or file storage. A configured email delivery service handles authentication emails. Cloudflare Turnstile may be used for anti-abuse checks, and Google Fonts may serve interface fonts.",
      "AI requests and consenting PDF extraction can send supplied text or selected context to Google Gemini. Generated responses, usage information and cache records may be retained to operate those features. Read the request-specific notice and avoid sending sensitive personal information.",
      "Provider processing locations, subprocessors and contractual retention settings depend on the deployment. We do not promise a particular hosting region. Provider records are not necessarily erased immediately when an application action is taken; the retention requirements below and any applicable legal obligations govern our handling of those records.",
    ],
  },
  {
    id: "visibility",
    title: "5. Who can access information",
    paragraphs: [
      "Personal study endpoints are scoped to the signed-in account. Class and institution features use explicit membership, teaching or administrator permissions. Authorised operators may need access to investigate support or security issues.",
      "Public catalogue material and institution support guidance are intentionally accessible without sign-in. Other material may be accessible through its own public URLs. Do not assume that every uploaded learning asset is confidential merely because it was submitted while signed in.",
      "The application does not include an advertising-data marketplace. Any future analytics, advertising, additional sharing or material change in processing needs a corresponding review and notice update.",
    ],
  },
  {
    id: "storage",
    title: "6. Browser storage and account sessions",
    paragraphs: [
      "The application uses browser storage for sign-in/session information and preferences such as display mode and sidebar appearance. Provider sessions can include a refresh token in browser session storage. Protect shared devices and sign out when finished.",
      "AcadBud records sessions so that you can inspect and revoke application access. Device labels are approximate. Revoking an application session does not by itself promise that every token or record held by another provider has been deleted.",
    ],
  },
  {
    id: "retention",
    title: "7. Retention and deletion",
    paragraphs: [
      "We retain account and study information while your account is active as needed to provide the service. To request account deletion, email the contact address below from your registered email address. We may ask for information needed to verify ownership and will confirm when account deletion has been completed. Signing out or revoking a session does not delete your account.",
      "After account deletion, we retain associated personal information for up to 90 days, then delete it or irreversibly anonymise it. This period runs from the date account deletion is completed, rather than the date of your request. It includes residual copies in backups and records held by service providers on our behalf. Retained copies are not used to restore ordinary account access.",
      "Where applicable law or a binding legal requirement requires particular records to be kept longer, we retain only the necessary information for that requirement, restrict its use and delete or anonymise it when that requirement ends. Information irreversibly anonymised so it can no longer identify you may be retained.",
    ],
  },
  {
    id: "choices",
    title: "8. Your choices and requests",
    paragraphs: [
      "Settings lets you update your display name, manage study and inbox preferences, control supported security settings, and download a bounded study backup. That backup is not a complete account export and identifies excluded collections and any truncation.",
      "You can contact the operator with questions or requests concerning access, correction or deletion. Account ownership may need to be verified before acting on a request. Applicable legal requirements and legitimate security or recordkeeping needs may affect what can be removed and when.",
    ],
  },
  {
    id: "children",
    title: "9. Younger users",
    paragraphs: [
      "AcadBud is intended primarily for college-level learning. Where applicable law requires parental or guardian consent or additional safeguards for a younger user, those requirements apply. Contact us before submitting personal information on behalf of a child who requires such consent.",
      "If you believe a child has provided personal information without legally required authorisation, contact us so we can investigate and take appropriate steps, including restricting access or deleting the information where required.",
    ],
  },
  {
    id: "contact",
    title: "10. Contact and changes",
    paragraphs: [
      "Use the contact information below for account and privacy enquiries or to raise a concern about how your information is handled. We will update the effective date when this policy changes and communicate material changes where required.",
    ],
  },
];

export default function LegalPage({ kind = "privacy" }) {
  const isTerms = kind === "terms";
  const title = isTerms ? "Terms & Conditions" : "Privacy Policy";
  const sections = isTerms ? TERMS : PRIVACY;
  const heading = useRef(null);
  useEffect(() => {
    const previous = document.title;
    document.title = `${title} | AcadBud`;
    heading.current?.focus();
    return () => {
      document.title = previous;
    };
  }, [title]);
  return (
    <main className="ab-legal-page">
      <header className="entry-header">
        <Link className="entry-brand" to="/" aria-label="AcadBud home">
          <span className="ab-monogram" aria-hidden="true">
            a
          </span>
          <b>AcadBud</b>
        </Link>
        <Link className="fresh-action fresh-action-outline" to="/">
          <ArrowLeft size={14} /> Back to AcadBud
        </Link>
      </header>
      <div className="ab-legal-heading">
        <span className="fresh-overline">ACADBUD / LEGAL INFORMATION</span>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p>
          {isTerms
            ? "How the learning workspace is intended to be used, and the responsibilities around accounts and materials."
            : "What the current features handle, why they handle it, and the choices available to you."}
        </p>
        <div>
          <span>Effective date: {LEGAL_VERSION}</span>
        </div>
      </div>
      <div className="ab-legal-layout">
        <aside>
          <nav aria-label="On this page">
            <b>On this page</b>
            {sections.map((section) => (
              <a href={`#${section.id}`} key={section.id}>
                {section.title}
              </a>
            ))}
          </nav>
        </aside>
        <article className="ab-legal-document">
          {sections.map((section) => (
            <section id={section.id} key={section.id}>
              <h2>{section.title}</h2>
              {section.paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </section>
          ))}
          <section className="ab-legal-contact">
            <FileText size={20} />
            <div>
              <h2>Contact</h2>
              <p>{OPERATOR}</p>
              <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
            </div>
          </section>
          <Link
            className="fresh-action fresh-action-outline"
            to={isTerms ? "/privacy" : "/terms"}
          >
            {isTerms
              ? "Read the Privacy Policy"
              : "Read the Terms & Conditions"}
            <ArrowRight size={14} />
          </Link>
        </article>
      </div>
      <footer className="entry-footer">
        <b>AcadBud</b>
        <LegalLinks />
        <Link to="/">Return to the workspace</Link>
      </footer>
    </main>
  );
}
