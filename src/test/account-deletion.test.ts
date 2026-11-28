// Deleting the account copy removes personal progress from our servers and nothing else: the purchase stays valid.
// Real request handler + in-memory stores + isolated test provider (see premium-e2e-harness).
import { describe, expect, it } from "vitest";
import { freeLibrary } from "../passport/content";
import { add, emptySave, members, type Save } from "../passport/progress";
import { notifKey } from "../server/passport/push-store";
import {
  Device,
  HOUR,
  KEY,
  PREMIUM_IDS,
  customerId,
  customerKeys,
  sub,
  world,
} from "./premium-e2e-harness";

const FREE_ID = freeLibrary()[0]!.id;
const FREE_ID_2 = freeLibrary()[1]!.id;
const withDone = (...ids: string[]): Save => ({
  ...emptySave(),
  done: ids.reduce((s, id, i) => add(s, id, 1000 + i), emptySave().done),
});
const del = (d: Device) => d.call("POST", "/api/account/delete", { confirm: "DELETE" });

describe("account deletion keeps the purchase valid and brings nothing back", () => {
  it("sign in again with the purchase code: a fresh account, no old progress, access still active", async () => {
    const w = world();
    const a = new Device(w);
    await a.activate(KEY, withDone(FREE_ID, FREE_ID_2));
    await a.call("POST", "/api/push/subscribe", { subscription: sub() });
    const oldId = customerId(w);
    expect((await del(a)).status).toBe(200);

    const again = new Device(w);
    const r = await again.restore(); // no local save on this device
    expect(r.status).toBe(200);
    expect(r.json["entitled"]).toBe(true);
    expect(members(r.json["save"].done)).toEqual([]);
    expect(customerId(w)).not.toBe(oldId);
    expect(w.customers.keys()).not.toContain(notifKey(oldId));
    expect(
      (await again.premium()).json["adventures"].map((x: { id: string }) => x.id).sort(),
    ).toEqual([...PREMIUM_IDS].sort());
    expect((await again.progress()).json["save"].done).toEqual(emptySave().done);
    expect((await again.session()).json).toMatchObject({ entitled: true, status: "active" });
  });

  it("another device still holding the old cookie can neither read, write nor restore the deleted copy", async () => {
    const w = world();
    const a = new Device(w);
    const other = new Device(w);
    await a.activate(KEY, withDone(FREE_ID));
    await other.restore();
    expect((await del(a)).status).toBe(200);
    expect((await other.session()).status).toBe(401);
    expect((await other.progress()).status).toBe(401);
    expect((await other.premium()).status).toBe(401);
    expect((await other.put(withDone(FREE_ID_2))).status).toBe(401);
    expect((await other.call("POST", "/api/account/export", {})).status).toBe(401);
    expect(customerKeys(w)).toEqual([]); // nothing was recreated by the stale writes
    expect(w.customers.keys()).toEqual([]);
  });

  it("a purchase refunded after the deletion still refuses; deleting a refunded copy does not make it valid", async () => {
    const w = world();
    const a = new Device(w);
    await a.activate();
    await del(a);
    w.provider.setStatus(KEY, "refunded");
    w.clock.t += 25 * HOUR;
    const b = new Device(w);
    const r = await b.restore();
    expect(r.status).toBe(403);
    expect(r.json["reason"]).toBe("refunded");
    expect(customerKeys(w)).toEqual([]);

    // Refunded first, then deleted (a refunded customer can still hold a session): same result.
    const w2 = world();
    const c = new Device(w2);
    await c.activate();
    w2.provider.setStatus(KEY, "refunded");
    w2.clock.t += 25 * HOUR;
    expect((await c.premium()).status).toBe(403);
    expect((await del(c)).status).toBe(200);
    const d = new Device(w2);
    expect((await d.restore()).status).toBe(403);
    expect((await d.activate()).status).toBe(403);
  });

  it("local data on a device is only uploaded when that device signs in; the deleted server copy is never used as a source", async () => {
    const w = world();
    const a = new Device(w);
    await a.activate(KEY, withDone(FREE_ID));
    await del(a);
    // A device with its own local progress signs in: that local progress (and only it) becomes the new account.
    const b = new Device(w);
    const r = await b.restore(KEY, withDone(FREE_ID_2));
    expect(members(r.json["save"].done)).toEqual([FREE_ID_2]);
    // A device with no local data gets an empty account.
    const c = new Device(w);
    expect(members((await c.restore()).json["save"].done)).toEqual([FREE_ID_2]); // same purchase = same new account
  });
});
