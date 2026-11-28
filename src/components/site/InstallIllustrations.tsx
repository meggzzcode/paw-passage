// Install guide "what to look for" panels. They show the same line glyphs browsers use (share, add, menu, install),
// labelled in words, instead of drawings of a phone. No screenshots of any browser are shown, because menus differ
// by device and version. Decorative glyphs are aria-hidden; the label text carries the meaning.
import type { ReactNode } from "react";
import { ChevronRight, Download, EllipsisVertical, Monitor, Share, SquarePlus } from "lucide-react";

export const LOOK_FOR_NOTE = "Look for this. Wording and icons differ a little between devices.";

function Look({ label, items }: { label: string; items: { icon: ReactNode; text: string }[] }) {
  return (
    <figure className="ins-fig" aria-label={label}>
      <ul className="ins-look">
        {items.map((it, i) => (
          <li key={it.text}>
            {i > 0 && <ChevronRight className="ins-look-next" size={18} aria-hidden="true" />}
            <span className="ins-look-item">
              <span className="ins-look-icon" aria-hidden="true">
                {it.icon}
              </span>
              <span>{it.text}</span>
            </span>
          </li>
        ))}
      </ul>
      <figcaption>{LOOK_FOR_NOTE}</figcaption>
    </figure>
  );
}

export function IosShareFigure() {
  return (
    <Look
      label="On iPhone, tap Share in Safari, then Add to Home Screen."
      items={[
        { icon: <Share size={24} strokeWidth={1.75} />, text: "Share" },
        { icon: <SquarePlus size={24} strokeWidth={1.75} />, text: "Add to Home Screen" },
      ]}
    />
  );
}

export function IosAddFigure() {
  return (
    <figure className="ins-fig" aria-label="The app icon that appears on your home screen.">
      <div className="ins-look">
        <span className="ins-look-item">
          <img
            src="/icons/icon-192.png"
            alt=""
            width={56}
            height={56}
            className="ins-appicon"
            loading="lazy"
            decoding="async"
          />
          <span>Paws &amp; Passage, on your home screen</span>
        </span>
      </div>
      <figcaption>{LOOK_FOR_NOTE}</figcaption>
    </figure>
  );
}

export function AndroidMenuFigure() {
  return (
    <Look
      label="On Android, open the Chrome menu, then Install app or Add to Home screen."
      items={[
        { icon: <EllipsisVertical size={24} strokeWidth={1.75} />, text: "Menu" },
        { icon: <Download size={24} strokeWidth={1.75} />, text: "Install app" },
      ]}
    />
  );
}

export function DesktopFigure() {
  return (
    <Look
      label="On a computer, use the install icon at the right end of the address bar in Chrome or Edge."
      items={[
        { icon: <Monitor size={24} strokeWidth={1.75} />, text: "Install icon in the address bar" },
        { icon: <Download size={24} strokeWidth={1.75} />, text: "Install" },
      ]}
    />
  );
}
