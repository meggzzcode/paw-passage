import { LogOut, MonitorSmartphone, Trash2 } from "lucide-react";
import type { AccountItem } from "./nav-items";

/** The small icon in front of an account menu row (desktop menu and phone sheet share it). */
export function AccountIcon({ kind }: { kind: AccountItem["icon"] }) {
  const Icon = kind === "restore" ? MonitorSmartphone : kind === "clear" ? Trash2 : LogOut;
  return <Icon size={18} aria-hidden="true" className="pp-account-ico" />;
}
