# Adding a testimonial

Testimonials live in `content/testimonials.yml` and are edited in Pages CMS under **Testimonials**. Nothing needs a code change.

1. Get the reviewer's permission to publish their words and the display name they want shown (a pseudonym is fine; say so to them).
2. In Pages CMS open **Testimonials** and add an entry: short id, display name, their words exactly as given, rating (only if they gave one) and a topic (used to choose the short selection on the purchase page: `value`, `ease`, `keepsakes` are preferred there).
3. Turn **Approved** on and save. Until then the entry is a draft and never shows.
4. Optional: **label** (shown after the name) and **relationship note**. Leave both empty for no label. Use "Verified purchase" only when you actually verified the purchase. Never add a label you cannot support.

Rules the site enforces (tests cover them):

- An entry renders only when approved is on and it has both text and a display name.
- With no approved entries, the homepage section, the purchase-page selection and the rating summary all stay hidden.
- The rating summary ("5.0 from N reviews") appears only with at least 10 approved ratings. It never says "verified" or "purchasers".
- Do not edit the words, invent a date, location, photo or name, and do not add fixtures to the live file.

Homepage: the full set, near the bottom before the final invitation. Purchase page: a selection of three.
