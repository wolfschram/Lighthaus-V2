# Design System Specification: The Cinematic Command Center

## 1. Overview & Creative North Star
The Creative North Star for this design system is **"The Digital Nocturne."** 

This system moves away from the "flat" web and toward a high-end, macOS-native editorial experience. It is designed specifically for neurodivergent focus, prioritizing high-contrast legibility without the sensory overload of cluttered lines. We break the "template" look by utilizing intentional asymmetry, deep atmospheric layering, and high-contrast serif typography. The goal is a "Command Center" that feels cinematic—as if the user is navigating a sophisticated piece of aerospace instrumentation rather than a standard productivity app.

---

### 2. Colors & Surface Philosophy
The palette is rooted in deep obsidian tones, utilizing Material Design 3 naming conventions to define functional roles within a dark-mode environment.

**Color Palette:**
- **Primary (Live/Active):** `#82cfff` | Container: `#4da8da` (The "Pulsing" core)
- **Secondary (Resolved):** `#a0d57d` | Container: `#245106`
- **Tertiary (Ideas):** `#dab9ff` | Container: `#b291d8`
- **Error (Alert/Overdue):** `#ffb4ab` | Container: `#93000a`
- **Surface:** `#141317`
- **Background:** `#0C0B0F`

#### The "No-Line" Rule
Standard 1px solid borders are strictly prohibited for sectioning. Boundaries must be defined through background color shifts. 
- A `surface-container-low` section sitting on a `surface` background creates a natural edge. 
- Navigation sidebars should use `surface-container-lowest` to recede, while the main content area occupies `surface-container`.

#### Surface Hierarchy & Nesting
Treat the UI as a series of physical layers—stacked sheets of obsidian and frosted glass.
1. **Level 0 (Base):** `surface-container-lowest` (`#0f0e12`) - Use for the "desk" or back-most layer.
2. **Level 1 (Sections):** `surface` (`#141317`) - The standard working plane.
3. **Level 2 (Cards):** `surface-container-high` (`#2b292e`) - For prominent interactive elements.

#### The "Glass & Gradient" Rule
To achieve the "Cinematic" feel, floating elements (Modals, Hover Tooltips, Context Menus) must use Glassmorphism:
- **Background:** `rgba(255, 255, 255, 0.04)`
- **Backdrop Blur:** `16px`
- **Saturate:** `1.2`
- **Signature CTA Texture:** Use a subtle linear gradient (from `primary` to `primary_container` at 135°) to give buttons a "lit" appearance.

---

### 3. Typography: The Editorial Edge
This system leverages a high-contrast pairing to ensure neurodivergent readability while maintaining an elegant, authoritative tone.

*   **Headings (Display/Headline):** **Fraunces**. A soft, elegant serif. Use this for page titles and major section headers to provide a "human" and editorial touch.
    *   *Scale:* `display-lg` (3.5rem) down to `headline-sm` (1.5rem).
*   **Body & Titles:** **Atkinson Hyperlegible**. Chosen for maximum character differentiation. Use for all functional UI text.
    *   *Scale:* `title-lg` (1.375rem) to `body-sm` (0.75rem).
*   **Data & System:** **JetBrains Mono**. For technical status, timestamps, and metadata.
    *   *Scale:* `label-sm` (0.6875rem).

---

### 4. Elevation & Depth
Depth is achieved through **Tonal Layering** rather than structural lines.

*   **The Layering Principle:** Instead of shadows, use "Surface Stacking." Place a `surface-container-lowest` card on a `surface-container-low` section to create a soft, natural lift.
*   **Ambient Shadows:** For floating glass panels, use extra-diffused shadows: `box-shadow: 0 24px 48px rgba(0, 0, 0, 0.5)`. The shadow must never be gray; it should be a deep, tinted version of the background.
*   **The "Ghost Border":** If a boundary is required for accessibility, use a "Ghost Border": `outline-variant` (`#3f484f`) at 15% opacity. Never use 100% opaque borders.

---

### 5. Components & Interaction Patterns

#### Buttons
- **Primary:** Gradient fill (`primary` to `primary_container`), `label-md` JetBrains Mono text (all caps, 0.05em tracking). Roundedness: `md` (0.375rem).
- **Secondary:** Ghost Border style. No fill, `outline` at 20% opacity.
- **Pulsing State:** Active/Live items must feature a `2px` outer glow using the `primary` color with a 2-second ease-in-out opacity animation (0.3 to 0.7).

#### Cards & Lists
- **Rule:** Forbid divider lines. Use vertical white space (`spacing-6`) or background shifts to separate items.
- **Density:** Maintain high information density by using `label-sm` for metadata, but ensure `body-md` has a line height of `1.6` for scannability.

#### Input Fields
- **State:** Resting state uses `surface-container-highest`.
- **Focus:** Transition to a `0.5px` Ghost Border in `primary` and a subtle inner glow.

#### Signature Component: The "Focus Beam"
A custom component for neurodivergent focus. A high-contrast, vertical bar (`4px` wide) using the `primary` color that sits to the left of the currently active task or data row, visually "anchoring" the eye.

---

### 6. Do's and Don'ts

#### Do
- Use **Fraunces** for large, atmospheric titles to break the "SaaS" look.
- Use **Atkinson Hyperlegible** for all instructional and body text to reduce cognitive load.
- Rely on the `spacing` scale (e.g., `spacing-8` for sections) to create breathing room.
- Use **Glassmorphism** for transient UI (overlays, menus) to keep the user grounded in the main context.

#### Don't
- **No pure black (#000):** Use the `background` token (`#0C0B0F`) to maintain atmospheric depth.
- **No 1px solid borders:** If you feel the need for a line, use a background color shift instead.
- **No "Drop Shadows":** Use tonal shifts or diffused ambient glows only.
- **No high-vibration colors:** Stick to the defined palette; the saturation is tuned to prevent sensory fatigue.

---

### 7. Layout & Spacing
The layout follows an **Intentional Asymmetry**. 
- Align primary data to a rigid grid on the left, but allow secondary metadata or "Ideas" (tertiary) to sit in floating, glass-morphic panels on the right. 
- Use the **Spacing Scale** religiously: `spacing-4` (0.9rem) for internal padding, `spacing-10` (2.25rem) for section gaps.

---

## Named Color Tokens

| Token | Value | Use |
|-------|-------|-----|
| `background` | `#141317` | App background |
| `surface` | `#141317` | Standard working plane |
| `surface-container-lowest` | `#0f0e12` | Deepest layer |
| `surface-container-low` | `#1c1b1f` | Sidebar/nav background |
| `surface-container` | `#201f23` | Main content area |
| `surface-container-high` | `#2b292e` | Cards, interactive elements |
| `surface-container-highest` | `#363439` | Input fields resting state |
| `primary` | `#82cfff` | Live/Active accent |
| `primary-container` | `#4da8da` | Primary buttons, active recording |
| `secondary` | `#a0d57d` | Resolved/OK state |
| `secondary-container` | `#245106` | Secondary container |
| `tertiary` | `#dab9ff` | Ideas, insights |
| `tertiary-container` | `#b291d8` | Tertiary container |
| `error` | `#ffb4ab` | Alert/Overdue |
| `error-container` | `#93000a` | Error container |
| `on-surface` | `#e6e1e7` | Primary text on surface |
| `on-surface-variant` | `#bfc8d0` | Secondary text |
| `outline` | `#899299` | Standard outline |
| `outline-variant` | `#3f484f` | Ghost borders (use at 15% opacity) |
| `surface-tint` | `#82cfff` | Tint overlay |

## Screen Index

| # | Screen | File |
|---|--------|------|
| 1 | Recording Indicator | `01-recording-indicator.html/png` |
| 2 | Google Calendar Integration | `02-calendar-integration.html/png` |
| 3 | Post-it Overlay | `03-post-it-overlay.html/png` |
| 4 | Gmail Integration | `04-gmail-integration.html/png` |
| 5 | Main Dashboard | `05-main-dashboard.html/png` |
| 6 | Promise Detail Card | `06-promise-detail.html/png` |
| 7 | Settings | `07-settings.html/png` |
