# Lessons from user testing (draft)

[← Back to README](../README.md)

This is a draft based on [study 1](study-report-1.md). We will revise it once the second session is done.

| # | Flaw or opportunity | Why it happens | Possible improvement | Level | Severity |
|---|---|---|---|---|---|
| 1 | A host cannot remove a guest. The participant looked for a way to do it and concluded that the only option was to cancel the whole table. | Seats belong to the guest in our design, so only the guest can give one up. We assumed a shared link among people who trust each other, but a link can be forwarded, and the host is the one who has to sit at the table. | Add a remove action next to each name in the roster, which frees the seat for the waitlist and notifies the guest. | Conceptual | Major |
| 2 | Guests are hard to trust when hosting for strangers. The participant pointed out that people "can set their name to whatever" and asked for more information about who joined. | The roster shows a preferred name and dining preferences only, even though every account comes from Touchstone and has a verified MIT email. | Show the MIT email or kerberos under each name for the host, and offer an optional class year or course on the profile. | Conceptual | Major |
| 3 | The poll allows one vote per person. The participant wanted to back several places, because people are usually fine with a couple of options. | We modeled the poll as picking a favorite, while the real question for a group is which places everyone can accept. | Switch to approval voting, where each person can mark every option that works for them, and show the option the most people accept. | Conceptual | Moderate |
| 4 | The dining profile has no place for a specific allergy. The participant asked for an allergy box after finding that the fixed dietary chips did not cover it. | Dietary restrictions are a fixed list of eight tags, and the notes field is described as "anything else for tablemates," which does not suggest allergies. | Add a free-text allergies field that shows as a tag in the roster and is passed to the group suggestions. | Linguistic | Moderate |
| 5 | The budget chips are unclear. The participant did not realize several could be selected, and did not know what the dollar signs meant. | The chips look like a single choice, and "Budget ($)" or "Moderate ($$)" has no price attached. | Add "select all that apply" under the heading, and label each tier with a price range per person. | Linguistic | Minor |

The time picker on the create form also drew a complaint ("not my favorite UI") next to a date picker that the participant found normal, which is a physical-level problem we will look at if the second session repeats it.
