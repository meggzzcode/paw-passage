// One row of the account area, in the familiar settings pattern: what it does, then a quiet action.
import type { ReactNode } from "react";

export function SettingRow({
  title,
  note,
  children,
  id,
}: {
  title: string;
  note?: ReactNode;
  /** The action (a button or link), or a confirmation. */
  children?: ReactNode;
  id?: string;
}) {
  return (
    <div className="pv12-setting" id={id}>
      <div className="pv12-setting-text">
        <p className="pv12-setting-title">{title}</p>
        {note && <p className="ed-meta">{note}</p>}
      </div>
      {children && <div className="pv12-setting-action">{children}</div>}
    </div>
  );
}

/** A small group heading for the account area (sentence case, plain). */
export function SettingGroup({
  title,
  children,
  labelId,
}: {
  title: string;
  children: ReactNode;
  labelId?: string;
}) {
  return (
    <section className="pv12-group" aria-labelledby={labelId}>
      <h3 className="ed-h3" id={labelId}>
        {title}
      </h3>
      <div className="pv12-rows">{children}</div>
    </section>
  );
}
