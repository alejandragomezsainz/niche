# Niché — final visual design (give this to Claude Code)

This replaces the visual design in the earlier build brief. Features, screens and rules in that brief stay the same unless this document says otherwise. Where the two disagree, this document wins.

The old theme names "Alpine" and "Midnight" are retired. The app now has two themes: **Cream** (light) and **Navy** (dark). The user picks one in Settings → Appearance. Default: Navy.

---

## 1. Colours

### Navy theme (dark)

| Role | Hex |
|---|---|
| Background | `#0B1630` |
| Text | `#F4EEE0` |
| Secondary text | `#AEB6C8` |
| Borders and dividers | `#27345A` |
| Card / panel background | `#121F40` |
| Photo placeholder, tone 1 | `#1B2A52` |
| Photo placeholder, tone 2 | `#243565` |
| Highlight (italic accents, small labels, points) | `#E3D2A4` |
| Primary button and active tab: fill / text | `#F4EEE0` / `#0B1630` |

After Midnight in Navy is one step darker: background `#060C1E`, panel `#0E1936`, borders `#22305A`, placeholders `#16244A` and `#1E2F5E`.

### Cream theme (light)

| Role | Hex |
|---|---|
| Background | `#F1E6CC` |
| Text | `#0F1C3F` |
| Secondary text | `#5A5F74` |
| Borders and dividers | `#D9CBA6` |
| Card / panel background | `#F8F0DC` |
| Photo placeholder, tone 1 | `#E2D4B0` |
| Photo placeholder, tone 2 | `#D6C69C` |
| Highlight (italic accents, small labels, points) | `#2A3A6E` |
| Primary button and active tab: fill / text | `#0F1C3F` / `#F1E6CC` |

Never use pure white or brown as a background.

### Vote colour (the only bright colour in the app)

Used only for Niche Wish: the "This week's vote is open" banner on the feed and the "Pick the one." header on the Niche Wish screen. Nothing else in the app uses it.

| Option | Background | Text | Small "Vote" chip: fill / text |
|---|---|---|---|
| Pink | `#FF2A8A` | `#2B0A18` | `#2B0A18` / `#FFE3F0` |
| Burgundy | `#6E1A2B` | `#F6EADF` | `#F6EADF` / `#4A0F1B` |

**Setting:** Settings → Appearance → "Vote colour", with two choices: Pink or Burgundy. Show this setting only to Insiders and above, because only they see the vote banner. Defaults: Pink in Cream, Burgundy in Navy. Once the user picks one, keep their choice in both themes.

---

## 2. Lettering

| Font | Use |
|---|---|
| **Bodoni Moda** | The "Niché" wordmark, screen titles, names of places and products, big numbers |
| **Cormorant Garamond**, italic, weight 600 | Only the headline inside the vote banner and header |
| **DM Sans** (400, 500, 700) | Everything else: body text, buttons, labels, tab bar |

Play upright against italic in titles. The second word is Bodoni Moda italic:

- Niche *Wish*
- The *Map*
- The *Weekend*
- After *Midnight*
- "Niché" and "Profile" stay upright

Screen titles are 32px, weight 500. Small labels are DM Sans 11px, weight 600–700, uppercase, letter-spacing 1.6px.

---

## 3. Shapes

- Buttons and chips: fully rounded pills (radius 26).
- Cards and banners: radius 22. Photo tiles: radius 18.
- Tab bar: a floating pill (radius 28, 1px border, panel background) with five items: Feed, Map, Weekend, Midnight, Profile. The active item is a filled pill in the primary button colours.
- Header on every screen: the keyhole-in-arch logo mark, then the title, with the bell and envelope icons on the right.
- No stickers, no textures, no drop-shadow decorations.

---

## 4. Screens

### Feed
1. Row of pills: Posts (active), Niche Wish, Houses.
2. Vote banner (see section 5 for what each level sees). Tapping it opens Niche Wish.
3. A row with the label "Latest from members" and a two-icon switch: **grid** and **one post at a time**. Remember the user's choice.
4. Posts:
   - **Grid view:** two columns of photos with uneven heights, like Pinterest. Under each photo: name · place on the left, like count on the right. Tapping a photo opens the full post.
   - **One-at-a-time view:** avatar, name, place and audience ("All members" or "Friends only"); the photo or video; likes and comments; caption.

### Niche Wish
- Header block in the vote colour: label "Week 52 · closes Sunday", headline "Pick the one.", then "Chosen by the founder. Voted by Insiders and Directors."
- A two-by-two grid of the week's items. Each card: photo, name (Bodoni Moda), percentage (Bodoni Moda italic, highlight colour), and a Vote pill. The item you voted for shows a filled "Voted" pill.

### Map
- Labels "Friends only" and "61 in 5 cities".
- Map card: pins are circles in the text colour with the friend count inside; the busiest city has an extra ring.
- Pills: Most visited (active), Lift a fork, In town.
- List of places: name in Bodoni Moda, a line of secondary text, and the points in Bodoni Moda italic in the highlight colour (for example "+120").

### Weekend
- Labels "Thursday pick · Madrid" and "Sent 9:00".
- Big lettering: "Friday" in Bodoni Moda, 78px, weight 400 (light, not bold), with "dinner" in Bodoni Moda italic, 50px, highlight colour, overlapping its lower right.
- Two cards: "Friday 21:30 · Houdini · 14 friends are in" with a filled "I'm in" pill; "Club · Saturday · [Club pick] · 9 friends are in" with an outlined "Join" pill.
- Pills: The Season, The Guest List, The Table.

### After Midnight
- Label "Open now · gone in 4 hours".
- Headline: "Out" in Bodoni Moda weight 600 and "tonight?" in Bodoni Moda italic, highlight colour, 46px.
- A thin-line martini glass icon to the right of the headline, in the highlight colour. This is the only illustration in the app.
- A small outlined "Post photo or video" pill and a very small "Report" text link.
- Two-column grid of photos. Each has a small dark badge in the top right with the time left ("3h 12m"). Name · place underneath.

### Profile
- Avatar, name in Bodoni Moda, then "School · years attended · city".
- Membership card (section 6).
- Three stat boxes: Friends, Keys, Places.
- Three-column grid of the member's posts.
- **Keys:** tapping a Key opens the iPhone share sheet, so it can be sent by WhatsApp, Instagram, Messages or copied as a link.

---

## 5. What changes by level

| Level | Vote banner on the feed | Niche Wish screen |
|---|---|---|
| Guest, Member | Quiet banner in the panel colour: "Insiders are voting", a "Results Sunday" chip, "X points to Insider" and a thin progress bar | Header in the panel colour: "Insiders are voting." and "Reach Insider to vote. You are X points away." The four items are shown without percentages or vote buttons; each says "Results Sunday" |
| Insider, Director, Founder | Banner in the vote colour: "This week's vote is open" with a "Vote" chip | Full voting screen |

---

## 6. Membership cards

The card changes colour as the member moves up. Layout is the same on every card: level label top left (small caps), keyhole mark top right, the member number in large Bodoni Moda italic ("No. 0058"), then city on the left and points on the right, with a thin progress bar to the next level.

| Level | Card background | Text | Number and keyhole | Border |
|---|---|---|---|---|
| Guest | `#F1E6CC` | `#0F1C3F` | `#0F1C3F` | Navy in Cream theme, cream in Navy theme |
| Member | `#1B2A52` | `#F4EEE0` | `#F4EEE0` | `#34457A` |
| Insider | `#5A1420` | `#F6EADF` | `#E3D2A4` | none |
| Director | `#08080A` | `#F4EEE0` | `#E3D2A4` | `#E3D2A4`, 1px |
| Founder (one card only, the app's founder) | Platinum: `linear-gradient(135deg, #F4F5F7 0%, #C6CAD1 42%, #ECEEF1 58%, #A9AEB6 100%)` | `#14161A` | `#14161A` | `#D5D8DD` |

**Founding members** (the first 500) do not get their own colour. Their card's label reads "Founding member · Insider" (or whichever level they hold), and it moves with them as the colour changes. The Founder card just says "Founder" and is No. 0001.

---

## 7. Still to decide (use placeholders for now)

- Points needed for each level.
- How many Keys each level gets.
