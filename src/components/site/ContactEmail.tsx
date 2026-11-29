import { site } from "@/config/site";

export function ContactEmail({ subject, label }: { subject: string; label?: string }) {
  if (!site.contactEmail) {
    return (
      <p className="ed-surface ed-meta">
        Our business email address is being set up and will appear here shortly.
      </p>
    );
  }
  return (
    <a
      href={`mailto:${site.contactEmail}?subject=${encodeURIComponent(subject)}`}
      className="ed-btn ed-btn-primary"
    >
      {label ?? `Email ${site.contactEmail}`}
    </a>
  );
}
