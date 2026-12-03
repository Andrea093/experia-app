# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Experia by CEINFES — Codebase Guide

> **Experia** is a web platform for teacher training in Experience-Centered Design (DCE). Teachers progress through interactive lessons, challenges, and final deliverables, supervised by instructors.

**Production:** https://experia-app.pages.dev  
**Version:** v15 (July 2026) — multi-course + 4 immersive themes + **Modo Aula en Vivo** (quiz sincrónico tipo Kahoot) + **análisis de ítems** (dificultad/discriminación/distractores)
**Oct 2026:** editor de ruta con selector de colegio (§16) + fórmulas e imágenes en el editor de preguntas (§5)
**Nov 2026:** banco de 670 preguntas (Matemáticas: 226 con rejilla CEINFES) con evidencias de la Guía Saber 11 y regla de competencias por ronda (§14) + sala de entrada para estudiantes con varios cursos (Database → Course access) + ajustes del testeo de la Clase en Vivo: confirmar respuesta, reloj/campana, competencia·tema·dificultad, tip del profesor, opciones barajadas, historial por calendario, comentarios de profesores (§17)

---

## Quick Start

```bash
npm install
cp .env.example .env          # Add VITE_SUPABASE_* vars
npm run dev                    # http://localhost:5173
npm run build                  # Production build
git push                       # Auto-deploys to Cloudflare
```

### Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Dev server on :5173 |
| `npm run build` | Production build → dist/ |
| `npm run preview` | Preview locally |

---

## Stack Overview

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend | React | 18.3.1 |
| Build | Vite | 5.4.10 |
| Hosting | Cloudflare Pages | — |
| Backend | Supabase (PostgreSQL) | Pro |
| Auth | Supabase Auth (JWT) | — |
| Data imports | XLSX | 0.18.5 |
| Avatares | @dicebear/core + @dicebear/styles | 10.x |

**Not used:** TypeScript, CSS frameworks (Tailwind), Redux, react-router, testing frameworks

---

## Architecture

**Frontend (React SPA):**
- Hash-based routing (`#/page/nodeId`)
- Custom reactive store (XS) — no Redux/Zustand
- Inline styles + CSS variables (dark mode + accent colors)
- Lazy-loaded pages per role (student/instructor/admin)

**Backend (Supabase):**
- PostgreSQL database with RLS (Row Level Security)
- JWT auth via Supabase Auth
- Realtime subscriptions to route_configs
- Edge Functions (Deno) for admin tasks

**Hosting (Cloudflare Pages):**
- Static SPA hosting
- Auto-deploys on git push
- Global CDN

---

## State Management (`src/store/store.jsx`)

**Custom store (80 lines)** — lightweight, reactive:

```javascript
const XS = createExpStore({
  isLoggedIn, user, page, nodeId,
  xp, completed, badges, notifications,
  selectedArea, accounts, submissions,
  routeConfigs, courses, courseModules
});

const useStore = (sel) => { /* React hook */ };
```

**Key actions:**
- `useStore(sel)` — Subscribe to state
- `nav(page, nodeId)` — Navigate
- `completeNode(id)` — Complete module, award XP
- `selectArea(areaId)` — Choose area
- `doLogout()` — Sign out

**Educational data (in code):**
- `AREAS` — 4 learning areas visibles (lectura, ciudadanas, matematicas, ciencias). `ALL_AREAS` incluye además `ingles` (`retired`, oct 2026: la asignatura no se aborda) solo para resolver datos históricos — usar `ALL_AREAS.find` para buscar el área de un registro y `AREAS` para listar/filtrar/ofrecer.
- `SHARED_MODULES` — Common modules (Intro, Empathy) for all students
- `AREA_CONTENT` — Area-specific modules 3 & 4, match pairs, simulations
- `BADGES` — 9 achievement types
- `LEVELS` — XP progression (0 → 3500+)

---

## Routing (Hash-Based)

**No react-router.** Pure hash routing with manual state sync:

- URL pattern: `#/page/nodeId` (e.g., `#/lesson/mod1`)
- Synced via `hashchange` event listener
- Deep links work; browser back/forward work
- Pages lazy-loaded per role

**Main pages:**
- `landing` — Signup/login
- `login` — Auth form
- `map` — Learning map (students)
- `lesson` — Content viewer
- `challenge` — Interactive retos
- `grid` — Final deliverables
- `profile` — User settings
- `admin-*` — Admin pages (users, courses, schools, analytics, cohorts)
- `instructor-*` — Instructor pages (dashboard, stats, route editor)

---

## Components (`src/components/`)

**Main components:**
- `Sidebar` — Role-based navigation
- `Header` — User info, theme toggle, notifications
- `ui.jsx` — Reusable library:
  - Btn (7 variants), Modal, ProgressRing/Bar
  - 19 SVG icons
  - NotifManager (toasts), Charts

**Design system:**
- CSS variables: colors, spacing, shadows, fonts (DM Sans)
- Dark mode: `[data-theme="dark"]`
- Accent options: `[data-accent="azul"|"esmeralda"]`
- Animations, gradients, glassmorphism

---

## Database (Supabase)

**Core tables:**

| Table | Purpose |
|-------|---------|
| `profiles` | User profile (extends auth.users) |
| `institutions` | Schools |
| `cohorts` | Teacher cohorts |
| `progress` | XP tracking (legacy) |
| `course_progress` | XP per course enrollment |
| `submissions` | Final deliverables |
| `challenge_attempts` | Challenge answers |
| `messages` | Instructor feedback |
| `route_configs` | Custom learning routes |
| `courses` | Course definitions |
| `course_modules` | Modules per course |
| `course_enrollments` | Student ↔ course matrícula (drives course switcher + `enrolledCourseId`) |
| `user_courses` | Per-user course access grant (strict gate, migration 0018) |
| `institution_courses` | Course enabled per institution |
| `live_sessions` | Live quiz session state (phase, current question, **snapshot SIN respuestas**) — migration 0022 |
| `live_session_keys` | Respuestas correctas + explicación de la sesión (SOLO el host las lee) |
| `live_participants` | Quien se unió por PIN (nombre, apellido, correo, salón) + puntaje/racha |
| `live_answers` | Respuestas enviadas (1 por participante/pregunta) |
| `presence_gates` | Código presencial vigente por módulo (`course_modules.requires_presence_code`) — SOLO el host lo lee |
| `presence_unlocks` | Qué estudiante desbloqueó qué módulo con el código presencial (permanente) — migration 0039 |

**Security:**
- RLS (Row Level Security) per role
- Helper functions: `is_admin()`, `is_instructor()`
- Students: read/write own data only
- Instructors: read students in institution
- Admins: full access

**Active/inactive access control** (migration 0017):
- `profiles.is_active` and `institutions.is_active` (both default `true`).
- A non-admin is blocked if their profile **or** their institution is inactive. Admins are never blocked.
- Enforced frontend-side via `getAccessBlockReason()` at login (`login.jsx`, shows message) and session restore (`main.jsx`, silent sign-out). Toggled from AdminUsers / AdminSchools. ⚠️ Currently logged-in users are blocked on next session, not kicked live.

**Course access — THREE tables that must stay in sync** (migration 0018):
A student seeing/entering a course depends on three separate tables. Mismatches between them are a recurring source of "el curso no aparece" bugs:
- `user_courses` (**strict gate**) — drives *"Elige tu curso"* (`CourseSelection.jsx`). A course only shows if there's a row here with `is_active=true` for that user. Managed from AdminUsers.
- `course_enrollments` (**matrícula**) — drives the multi-course switcher in `map.jsx` (`allEnrollments`) and `enrolledCourseId` (via `loadStudentSession`). Also gates `CourseSelection` vs `map` in `app.jsx`.
- `course_progress` — XP/completed/badges per enrollment.

**Sala de entrada (nov 2026):** el estudiante con más de un curso ve `RoomLobby.jsx` al ingresar (solo si llega al mapa; un enlace directo no se interrumpe). Se recuerda por sesión del navegador (`sessionStorage`), así que recargar no la repite y cerrar sesión sí. Con un curso no aparece. Las salas con clase en vivo salen de primeras, porque el banner solo mira la sala actual. Se reabre desde "Cambiar de sala" en el menú. El estado está en `roomChosen`/`roomLobbyOpen` y la condición en `selectHasManyRooms` (store); ⚠️ en `Sidebar`/`Header` ese selector va **antes** del `return null` por sesión cerrada, o React falla al iniciar o cerrar sesión. Reglas de acceso: las mismas de `user_courses`; para que un grupo entre directo a una sala basta con que solo tenga ese curso activo.

⚠️ **Pantallas fuera del shell (sala de entrada, "Elige tu curso", certificado público).** `html, body, #root` tienen `overflow:hidden` (`styles.css`), así que no hay scroll de página: cada una necesita su propio contenedor de **alto fijo** (`height`, no `minHeight`) con `overflowY:auto`. Con `minHeight:100vh` crece con el contenido y lo que no cabe queda cortado, sin barra. Tampoco usar `justifyContent:center` en un contenedor con scroll (deja la parte de arriba fuera de alcance): centrar con `margin:auto` en el hijo. Si se imprime, liberar el alto y el overflow en `@media print` (`.cert-scroll`). Además no tienen menú lateral: deben traer su propio botón "Cerrar sesión".

**Selector de sala (nov 2026):** `CourseSwitcher.jsx` en la cabecera muestra al estudiante con más de un curso "Estás en …" y lo deja cambiar desde cualquier página; con un solo curso no se pinta. `switchCourse` guarda `profiles.last_course_id` (`0085`) y `loadStudentSession` entra a esa sala si sigue teniendo matrícula y acceso; si no, a la primera matrícula por `enrolled_at`.

⚠️ **Access and enrollment must go together.** The store keeps them synced per action: `enrollInCourse`, `setUserCourseAccess`/`Bulk`, and `autoEnrollInstitutionStudents` all upsert *both* `user_courses` **and** `course_enrollments` (+ empty `course_progress`, never resetting existing). `switchCourse` creates a missing enrollment on the fly. The map switcher shows the **union** of enrollments + active access (`switchableCourseIds`) so a lagging table self-heals. Granting access never resets progress; revoking access removes nothing.
- ⚠️ Creating a course (seed or AdminCourses) grants **no** access — assign it per institution (Admin → Cursos, runs `autoEnroll`) or per user (AdminUsers) afterwards, or it appears to nobody.

**Course expiry per institution** (migration 0030): `institution_courses.expires_at` (nullable, `null` = indefinido). Set from AdminCourses when enabling a course for an institution (or edited later by clicking the institution pill). On expiry the course is fully revoked for that institution — **not** the soft "leave existing access alone" behavior of a manual disable: `sync_my_institution_courses()` (called on every student login via `loadStudentSession`) deactivates the expired `institution_courses` row **and** flips `user_courses.is_active=false` for that student/course. Same caveat as the `is_active` gate above: a currently-logged-in student isn't kicked live, only blocked on their next session.

**Realtime:**
- Subscribed to `route_configs` changes

---

## Session & Data Flow

**On app launch** (`src/main.jsx`):
1. Restore Supabase auth session
2. Load profiles, institutions, cohorts
3. Load role-specific data (submissions, etc.)
4. Load course_modules if courses enabled
5. Determine landing page (area/course selection guards)
6. Subscribe to route_configs realtime
7. Support deep links via hash
8. Render App with XS store hydrated
9. Timeout: 20 seconds max

**Idle auto-logout** (`src/lib/idleTimeout.js`): logs out after **30 min of inactivity** (`IDLE_LIMIT_MS`). Tracks last activity (mouse/keyboard/scroll/touch/click) in `localStorage` (`experia:last-activity`). `App` starts `startIdleWatch(doLogout)` while logged in; `restoreSession` (`main.jsx`) checks `isSessionExpired()` and refuses to restore a stale session on browser reopen; `doLogout` clears the marker.

---

## Key Patterns

### 1. Component Memoization

```javascript
const Sidebar = React.memo(({ mobileOpen }) => {
  const page = useStore(s => s.page);  // Re-render only if page changes
  // ...
});
```

Narrow selectors prevent unnecessary re-renders.

### 2. Responsive Design

```javascript
const isMobile = useMobile(768);  // Custom hook
```

Sidebar + header on desktop; mobile overlay on phone.

### 3. Inline Styles (No CSS Classes)

All styling via inline objects + CSS variables:
- Style isolation (no class conflicts)
- Theme switching via data attributes
- Dynamic colors at runtime

### 4. Module Completion

```
User completes challenge
  ↓
completeNode(id) → XS updates xp, completed[], badges[]
  ↓
Write to Supabase (progress or course_progress)
  ↓
Show XP popup + badge toast
  ↓
Next module unlocks (dependencies checked)
```

### 5. Challenge Types

`challenge_type` value (exact string, **no hyphens**) → component in `challenges.jsx`. Unknown values fall back to `designlab`.

| `challenge_type` | Mechanic | `challenge_data` shape |
|------------------|----------|------------------------|
| `dragdrop` | Reorder phrases | `{ dragItems: ["str", ...] }` (array of strings in correct order) |
| `empathy` | Sort cards into 4 quadrants | `{ empathyCards: [{id,text,correct}] }`, `correct ∈ piensa\|siente\|dice\|hace` |
| `simulation` | Multi-step decision tree | ⚠️ ignored — always renders the built-in generic `SIM_TREE` (store doesn't forward sim data) |
| `matching` | Connect concepts ↔ definitions | `{ matchPairs: [{id,concept,def}] }` |
| `quiz` | Multiple-choice questions | `{ questions: [{question,questionAfter?,options,correct, weight?, image?,imageHeight?,imagePosition?,optionImages?,explanation?,explanationImage?,timeLimit?,points?,difficulty?}], passage?, passingScore?, maxAttempts?, passMessage?, failMessage? }` |
| `truefalse` | Mark statements true/false | `{ statements: [{id,text,answer:bool}] }` |
| `fillblank` | Fill blanks from a word bank | `{ blanks: [{id,before,answer,after}] }` |
| `designlab` | Open-ended final (rubric) | n/a (rubric in `content`) |

**Adding a challenge type** (e.g. `truefalse`) touches: `challenges.jsx` (render component + dispatcher map), `store.jsx` (`dbModToAppMod` forward + `publishRouteToCourse` ×2), `route-editor/constants.js` (`CHALLENGE_TYPES` + `CTYPE_EMOJI`), `route-editor/EditorContents.jsx` (author UI) + `ChallengeEditorModal.jsx` (register), `route-editor/RoutePreviewModal.jsx` (preview), `games.jsx` (icon/label).

**Lesson `content`** is an array of sections rendered by `lesson.jsx`. Supported `type`s: `intro`, `text`, `quote`, `steps`, `reveal`, `image`, `callout`, `concepts`, `compare`, `video`, `embed`, `checklist`, `download`, `pdf`, `activity`, `slides` (`{title, desc, images:[{url,caption}]}`: imágenes fijas a ancho completo + visor a pantalla completa; la lección y las vistas en vivo se ensanchan si el módulo las tiene — se usa en el módulo 2, estructura de la Prueba Saber, imágenes en `public/estructura-saber/`, migración `0072`). There is **no** `heading` type. Cualquier sección acepta `tutorOnly: true` (casilla "Solo visible para el docente" en `CustomModuleModal`): `LessonBody` la omite si el usuario es `student` y a instructor/admin se la muestra con la marca "👩‍🏫 Solo docente" — es la guía de clase. `isTutorOnlySection` (lesson.jsx): si `tutorOnly` no está definido, las secciones tituladas "Qué es este bloque" / "Cómo ejecutarlo" cuentan como solo docente **por título** (además de la marca que puso `0071`), así siguen ocultas en cursos copiados o creados después aunque la marca no viaje; desmarcar la casilla guarda `tutorOnly:false` y las vuelve visibles. `steps`/`reveal`/`concepts` items use `t`/`d` keys; images use `url`.

**Módulos multipágina (`pagebreak`, ago 2026).** Un módulo tipo lección puede pedirle al estudiante llegar a la última pantalla antes de poder completarlo. Se implementa como un tipo de sección más, `{type:'pagebreak'}`, insertado entre las secciones normales de `content` — **no** es un nuevo esquema, así que viaja solo por todos los caminos que ya mueven `content` (store, RPCs, forks). `splitContentPages` (`lesson.jsx`) parte `content` por esos marcadores; sin ninguno devuelve **un solo grupo** con todo, así que la inmensa mayoría de las lecciones (sin saltos) no cambia de comportamiento.
- **Autoría:** botón "➗ Salto de página" en `CustomModuleModal.jsx`, junto a los tipos de sección normales pero fuera de `SECTION_TYPES` (no tiene campos propios, es un divisor). Se reordena/elimina igual que cualquier sección.
- **`LessonBody` acepta `page` (opcional).** Sin él (previews en `RoutePreviewModal`, `GuidedClassView`, `LiveHost`) renderiza TODO el contenido de corrido, filtrando los `pagebreak` — el instructor sigue viendo la lección completa de un vistazo. Con `page` (solo lo pasa `LessonView`) pinta únicamente esa página; el hero y la caja de tarea van solo en la página 0, los "Recursos adicionales del instructor" solo en la última.
- **Gate de completar:** en `LessonView`, si `content` tiene ≥1 salto, el criterio de scroll (85% desplazado) se desactiva por completo y se reemplaza por "estar en la última página" — no hace falta volver a hacer scroll dentro de ella. El botón "Completar lección" solo aparece en la última página; antes, el estudiante navega con "Anterior"/"Siguiente" (navegación libre, sin restricción de solo-avanzar) y un indicador "Página X de Y". Sin saltos, el módulo se comporta exactamente igual que siempre (gate por scroll).

**Tamaño de imágenes y visor de PDF (ago 2026).** `image` y `pdf` aceptan `width` y `height` opcionales (número = px; también `'80%'`, `'40rem'` — los normaliza `cssSize` en `lesson.jsx`). Se editan en `CustomModuleModal` (`SizeFields`), que es el editor de contenido de TODOS los módulos tipo lección, no solo los personalizados.
- ⚠️ **Vacíos = comportamiento histórico**: la imagen va a ancho completo con `objectFit:'cover'` y `maxHeight` 420 px, o sea **recortada**. Solo al escribir un alto se pasa a `contain` (imagen completa, sin recorte). Es deliberado: cambiar el default le habría cambiado el aspecto a todas las lecciones ya publicadas.
- `pdf` ≠ `download`: el primero se **lee incrustado** (`<object>`, alto 720 px por defecto), el segundo se **baja**. Es la alternativa a subir un documento largo como una imagen gigante. Botón **⛶ Ampliar** → overlay a pantalla completa (Escape para cerrar, `zIndex 6000` para quedar **sobre** los modales de `ui.jsx` (5000) y funcionar dentro de la vista previa del editor).
- **`allowDownload`** (por sección, `undefined`/ausente = permitido, para no cambiar los PDF ya publicados): en `false` se ocultan "Abrir en pestaña nueva"/descarga y el visor carga con `#toolbar=0&navpanes=0`.
  - ⚠️ **NO es un control de seguridad y no debe presentarse como tal.** El bucket `attachments` es público: quien tenga la URL baja el archivo, y `#toolbar=0` solo lo respetan bien Chrome/Edge. Es un freno para el uso normal. Para material realmente confidencial habría que servirlo con URLs firmadas de corta vida (bucket privado + `createSignedUrl`), que hoy no existe en el proyecto.
  - ⚠️ En **móvil** no se puede sostener la restricción: el PDF no se incrusta, así que la única forma de leerlo es abrirlo en el visor del teléfono (que ofrece compartir/guardar). Ahí se muestra el botón con la nota de material restringido.
- ⚠️ **En móvil el PDF no se incrusta**: iOS Safari y varios Android dejan el marco en blanco o solo pintan la primera página. `PdfSection` detecta `useMobile()` y ahí muestra una tarjeta con el botón "Abrir el PDF". No "arreglarlo" forzando el `<object>` en móvil.
- Nada de esto toca el esquema: viaja dentro de `content` (jsonb). La vista previa del editor lo hereda porque reusa `LessonBody`.

**Quiz `passage` + per-question fields** (lectura crítica y similares): a `quiz` reto can carry an optional `challenge_data.passage` (texto/imágenes mostrados **encima** de las preguntas) and each question accepts optional fields:
- `passage`: `{ intro, title, paragraphs:[str], source, images:[{url,caption,width,height}], imagesLayout:'row'|'column' }`. Rendered by `QuizPassage` in `challenges.jsx` con `objectFit:contain` (no recorta); `width`/`height` aceptan número (px) o string CSS.
- Por pregunta: `image`+`imageHeight`+`imagePosition` (imagen del enunciado; `imagePosition ∈ before|between|after` — helper `QuestionImage` en `challenges.jsx`, default `before`). `before`=arriba de la pregunta, `after`=bajo las opciones, `between`=**en medio del texto del enunciado**: parte la pregunta en `question` (antes de la imagen) + `questionAfter` (después). `optionImages` (array alineado por índice con `options`: imagen por opción para preguntas visuales — helper `OptionContent`; una opción es válida con texto **o** imagen), `explanation`+`explanationImage` (se muestran tras responder y en el repaso), `timeLimit`/`points`/`difficulty` (metadatos que alimentan el **Modo Aula en Vivo**). El cuadro del enunciado en el editor es un `textarea` ampliable (preguntas largas con párrafos). ⚠️ El **Modo Aula en Vivo** (`LiveQuestionView.jsx` + snapshot SQL de `create_live_session`) aún NO renderiza `imagePosition` (solo `image` arriba). `optionImages` sí, desde 0080 (`OptionImage`/`optionsLayout` en `LiveQuestionView.jsx`, también usados por `LiveHost.jsx`): con imágenes, las opciones van en rejilla de 2 columnas (1 en celular).
- Se autoran en `route-editor/QuizCreatorModal.jsx` (sección "texto/imágenes de apoyo" + "⚙️ Opciones avanzadas" por pregunta, con reordenar/duplicar). El store reenvía `passage` y el array `questions` completo, así que campos nuevos por pregunta viajan solos.
- **Subida de imágenes in-app:** componente reutilizable `ImageUploader` (`ui.jsx`) → sube a Supabase Storage bucket `attachments` (carpeta `passage-images`) y devuelve la URL pública vía `onUploaded(url)`. El bucket `attachments` debe ser **público**.
- **Texto enriquecido ligero (enunciado + opciones):** el texto de pregunta/`questionAfter`/opciones respeta espacios y saltos de línea y soporta markup mínimo — `**negrilla**` y `{{#e8732c|color}}` (hex 3–8 díg.). Sin librerías: `parseRich`/`RichText` (render, `whiteSpace:pre-wrap`) y `RichInput` (editor con mini-barra B + colores que envuelve la selección) viven en `ui.jsx`. El markup se guarda como texto plano dentro de `challenge_data`, así que viaja solo y es retrocompatible. Aplicado en `QuizCreatorModal.jsx` (autoría) y `challenges.jsx` (`QuizChallenge`/`PollChallenge`, enunciado + opciones + repaso + mensaje de acierto/error); el Modo Aula en Vivo y el panel del profesor también pintan con `RichText`/`QuestionText`.
- **Fórmulas e imágenes en el texto (oct 2026):** `\( … \)` = fórmula en línea, `\[ … \]` = fórmula centrada (LaTeX, renderizada con **KaTeX**), `![alt|ancho](https://…)` = imagen en el punto del texto. La barra de `RichInput` trae **∑ Fórmula** (`FormulaPanel`: paleta por grupos —básico, griego, cálculo, química— + vista previa; si la selección ya es una fórmula, la abre para editarla) y **🖼️ Imagen** (sube con `uploadImageFile` e inserta en el cursor); bajo el campo aparece "Así lo verá el estudiante" cuando hay fórmulas o imágenes. La explicación de la pregunta también usa `RichInput`.
  - ⚠️ **No usar `$…$` para fórmulas**: el banco y las preguntas existentes usan `$` para pesos ("$5.000").
  - ⚠️ KaTeX (~260 KB + CSS + fuentes) se carga con `import()` la primera vez que se pinta una fórmula (`loadKatex`) y está excluido del precaché (`'**/katex*', '**/KaTeX_*'` en `vite.config.js`). No importarlo estático en `ui.jsx`: entraría al bundle principal de todos.
  - `tableCells` aparta fórmulas, imágenes y color antes de partir por `|`: un `|x|` dentro de una fórmula no crea columnas.

### 6. Content as Code (No CMS)

All lesson text, images, match pairs, simulations live in `store.jsx`. Change content → commit + push → auto-deploy. Version control built-in.

### 7. Immersive Course Themes

A course can have an immersive visual theme via the `courses.theme` column. Active themes:

| `theme` | Course | Character |
|---------|--------|-----------|
| `detective` | Lenguaje | Vera Clío |
| `escape-room` | Matemáticas | — |
| `lab` | Ciencias Naturales | — |
| `time-travel` | Ciencias Sociales | Prof. Kronos |

- **Activation:** `getActiveCourseTheme()` reads `theme` of the enrolled course. `<CourseAmbient>` (in `app.jsx`) subscribes **once** to the active theme and lazy-loads the matching `*Ambient.jsx` overlay (each is a separate chunk — only downloaded when its course is active). Themed end-of-module celebration in `ThemeCelebration.jsx`.
- **Adding a theme:** add the `theme` value to `AdminCourses.jsx` (`THEME_HINTS` + `<option>`), build a `*Ambient.jsx`, register it in `CourseAmbient.jsx`, add a branch in `ThemeCelebration.jsx`, and a character entry in `src/lib/characters.jsx`.
- **Characters (reactive):** `src/lib/characters.jsx` is the single registry (theme → character: avatar SVG, ilustración `art`, `side`/`flip`, paleta `ui` + `fx`, `lines` por contexto). `CharacterFloat` (lazy-loaded via `CourseAmbient`) renders the active theme's character and reacts to events fired with `reactCharacter(context)` — contexts: `idle`, `lessonIntro`, `correct`, `wrong`, `moduleComplete`, `routeComplete`. Triggered from `lesson.jsx` (intro/complete) and `recordAttempt` in `store.jsx` (correct/wrong by score). Missing lines fall back to `idle`; missing character/art = nothing renders.
- **Tutor de cuerpo entero (jul 2026):** cada tema tiene una ilustración en `public/tutores/*.png` (1920×1080, figura a la izquierda, resto transparente). **No se recortan los archivos**: `characters.jsx` guarda el recuadro útil en fracciones (`art.body` para la figura, `art.head` para la insignia) y `cropStyle()`/`cropAspect()` lo encuadran por CSS. ⚠️ **Posición fija: los cuatro tutores entran por la DERECHA** (`side:'right'`, `flip:true` para que gesticulen hacia el centro) y el avatar del estudiante por la **izquierda** — el estudiante siempre sabe dónde mirar. En reposo solo se ve una insignia circular con la cara; cuando hay algo que decir el tutor irrumpe, habla con máquina de escribir y se retira solo (5–12 s según el largo de la frase; clic en la figura = se va antes; clic en la insignia = vuelve). Efectos en `styles.css` (prefijo `.xch-*`): estelas de velocidad, destello de silueta, aura, anillos de impacto, partículas y un barrido de luz — la silueta y el barrido se recortan con `mask-image` de la propia ilustración, así los efectos se pegan al personaje y no a un rectángulo. `fx.entrance` da el toque por tema: `flash` (detective), `spark` (escape-room), `scan` (lab), `warp` (time-travel). Respeta `prefers-reduced-motion` y va en `z-index:150` (bajo modales y toasts).
- **Seeds:** course content lives in `supabase/migrations/0013`–`0016`. These are **run manually** in the Supabase SQL Editor (git push deploys only the frontend; migrations are never automatic). Canonical correct template: `0013`. They must match the real `course_modules` schema (id uuid auto, `"order"`, `is_enabled`, `area_id`, `challenge_type`, `challenge_data`) and the content shapes in §5.
- ⚠️ **`--bg-alt` tampoco estaba redirigida (nov 2026)** en `escape-room`, `lab` y `time-travel`: las pistas de las barras salían casi blancas sobre el fondo oscuro.
- ⚠️ **`--text-sec` sin redirigir = texto casi invisible (sep 2026).** Cada tema redefine un bloque de variables CSS globales (`--bg`, `--text`, `--muted`, `--purple*`, `--dark`…) para verse legible sobre su fondo oscuro propio. `--text-sec` (texto de párrafo dentro de `callout` y otras secciones de `lesson.jsx`) se quedó SIN redirigir en `lab` y `time-travel` (`escape-room` tampoco la tenía hasta este fix; `detective` sí la traía bien) — como los temas activan `applyLightOnly()` (app.jsx), esa variable seguía con su valor de modo claro (`#4A4A5E`, gris oscuro para fondo blanco) sobre un fondo casi negro: prácticamente ilegible. Al agregar un tema nuevo o tocar estos bloques, **verificar que TODAS las variables de texto de `:root` tengan su redirección** (no solo `--text`/`--dark`/`--muted`) — es fácil que un texto secundario se cuele sin dueño.

### 8. Modo Aula en Vivo (quiz sincrónico tipo Kahoot)

Capa **sincrónica** sobre los cursos existentes: el profesor lanza un quiz en vivo y la pantalla de cada estudiante queda **encadenada a su ritmo** (no puede adelantarse). Pensado para el aula. Backend en `0022_live_classroom.sql` (ejecutar manual en SQL Editor).

- **Ingreso del estudiante (dic 2026, `0091`): con su cuenta y el CÓDIGO de su clase.** Un mismo curso puede estar en vivo en varios salones a la vez, con profesores y estudiantes distintos, y la base no sabe de qué salón es cada estudiante: el código que proyecta el profesor (`live_sessions.code`, en el panel, en cada portada de la presentación y en el QR) lo dice. El estudiante lo escribe en el aviso de su curso (`GuidedSessionBanner`) → RPC `join_live_session_by_code(p_code, p_course_id)`, que exige sesión iniciada, que la clase sea del curso efectivo del estudiante y que tenga acceso. ⚠️ **Ya no hay participantes anónimos**: `join_live_session` (nombre/correo/salón a mano) y `join_live_session_for_course` (que unía a la clase **más reciente** del curso y mezclaba salones) quedaron sin permiso. `#/live/<código>` (`LivePlay.jsx`) solo guarda el código (`savePendingCode`) y lleva a iniciar sesión o al curso; el aviso lo usa y entra solo. Tras recargar, vuelve a entrar con el código guardado. El profe lanza desde el sidebar instructor → "Aula en Vivo" (page `live-host`, también en switch admin).
- **Flujo por pregunta (lo dicta el profe):** `lobby → question → reveal → explanation → (siguiente pregunta)`, repetido pregunta por pregunta, y `podium` al terminar la última. El estado vive en `live_sessions`; estudiantes y host se suscriben por realtime (`subscribeSession`/`subscribeParticipants` en `lib/liveClient.js`) + red de seguridad por poll cada 7s y en `visibilitychange`. ⚠️ **Sin tabla de posiciones intermedia (sep 2026):** existió una fase `leaderboard` entre `explanation` y la siguiente pregunta, pero se quitó a pedido — el ranking parcial competía por atención con la explicación de cada pregunta. **Ranking parcial de vuelta (oct 2026), pero sin fase propia:** `LiveRanking` (`components/LiveSequence.jsx`) va debajo del contenido en el panel del profesor (oculto solo mientras la pregunta está abierta) y, para el estudiante, debajo del revelado/explicación en `LiveQuestionView`; aparece solo cuando alguien ya sumó puntos. **Secuencia didáctica:** `LiveSequence` (misma barra de pasos para el profesor —clicable— y el estudiante, vía `SequenceCtx` en `GuidedClassView`); el host filtra módulos `is_enabled=false` para coincidir con lo que recibe el estudiante. Botón ⛶ de pantalla completa en el panel para proyectar. La fase sigue listada en el comentario del esquema de `0022_live_classroom.sql` (migración ya aplicada, no se edita en retrospectiva) pero el frontend ya no la usa.
- **Modo presentación del profesor (oct 2026, `components/LivePresentation.jsx`).** Es la vista **por defecto** del panel (`experia:live-present`; "✕ Panel" vuelve a la vista anterior). Escenario oscuro a pantalla completa, tipo PowerPoint: ◀/▶ abajo + teclado (→, Espacio, AvPág / ←, AvPág arriba — sirve un control remoto de presentaciones), `R` ranking, `N` notas. En una lección cada sección es una diapositiva (más una portada); las secciones "Solo docente" NO se proyectan como diapositiva, van en 📝 Notas. El estudiante sigue viendo la lección completa (no sigue la diapositiva del profesor). En una ronda, ▶ hace el paso que toca (comenzar → mostrar resultados → explicación → siguiente pregunta → siguiente módulo). Colores del escenario literales (proyección, no depende del tema). `Podium` vive ahora en ese archivo.
- **Tiempo por pregunta = 2 min (oct 2026).** `LIVE_QUESTION_SECONDS` (`liveClient.js`); el profesor lo cambia en el panel o en la barra de la presentación (`experia:live-qsecs`). `applyLiveTimeLimit` reescribe `time_limit_s` de TODAS las preguntas del snapshot de la sesión cada vez que entra un módulo (update directo, policy `ls_host_all`) — el `timeLimit` de cada pregunta en `challenge_data` ya no manda en la clase en vivo. El puntaje del servidor usa ese tiempo desde `0083` (aplicada): `submit_live_answer` lee primero el `time_limit_s` del snapshot de la sesión y solo después el de la llave.
- **Barra del estudiante (oct 2026).** `LiveScoreBar` (`LiveQuestionView.jsx`): mis puntos · mi puesto de N · pregunta/paso actual, y "Ver ranking" (top 5 + su fila). En la vista guiada va en TODAS las pantallas (lecciones incluidas), bajo la secuencia; `GuidedClassView` suscribe los participantes una sola vez (`useLiveParticipants`) y se los pasa a `LiveQuestionView` (`parts`, `scoreBar={false}`). ⚠️ Mientras la pregunta está abierta la lista se **congela** (`useFrozenParts`): el puntaje se suma al enviar, así que mostrarlo en vivo adelantaría si acertó. El ranking bajo el revelado ahora sale siempre (antes solo si alguien ya tenía puntos).
- **Anti-trampa:** la respuesta correcta NO está en lo que leen los estudiantes. `live_sessions.questions` es un snapshot **sin `correct`**; las respuestas/explicación viven en `live_session_keys` (solo el host la lee por RLS). Toda escritura de estudiante pasa por RPCs **SECURITY DEFINER**: `join_live_session`, `submit_live_answer` (calcula el puntaje **en el servidor**: `base*(1-0.5*tiempo/límite)`, racha). Control del profe: `create_live_session` (arma snapshot+keys), `live_set_phase`, `live_goto`, `live_end`. El "revelado" lo dispara el host (copia correct+explicación a `live_sessions.current_reveal`).
- **Routing público:** `PUBLIC_PAGES=['cert','live']` en `store.jsx` permite el deep link sin sesión (3 puntos gated del hash routing + un bootstrap inicial); `app.jsx` renderiza `live` **antes** del gate de login (igual que `cert`).
- **Pulido:** `lib/sound.js` (beeps; el acierto/error suena en `reveal`, no al enviar, para no adelantar el resultado), QR del PIN (api.qrserver.com), `Podium` animado + `Confetti`, botón de silencio (`experia:live-muted`).
- **Origen del contenido:** reúsa los retos `quiz` del curso (incluye `timeLimit`/`points`/`difficulty`/`explanation` por pregunta, §5). El host snapshotea las `questions` del módulo elegido.
- ⚠️ **Sesiones que nunca terminaban (jul 2026, `0047`).** Una sesión solo pasaba a `status='ended'` con el botón "Finalizar clase en vivo", que **solo aparecía al llegar al último módulo**; "Salir del panel" no cerraba nada. Si el profesor abandonaba a mitad, la fila quedaba activa para siempre y —como el banner del estudiante busca cualquier sesión del curso con `status <> 'ended'`— **todos los estudiantes seguían viendo la invitación indefinidamente**. Arreglado en tres capas: botón de finalizar disponible en todo momento + aviso al salir sin finalizar (`LiveHost.jsx`); el banner ignora sesiones de más de `GUIDED_MAX_AGE_HOURS` (8 h, `liveClient.js`); y `create_live_session` cierra las anteriores del mismo curso (0047, que además limpia las colgadas de una vez). Al tocar esta zona, no reintroducir un camino que deje sesiones abiertas.
- **Personajes en la clase guiada:** `GuidedClassView` se renderiza **fuera del shell** (app.jsx retorna antes de `<CourseAmbient/>`), así que monta el tutor a mano con `WithTutor` si el curso tiene tema. `LiveQuestionView` dispara `reactCharacter('correct'|'wrong')` en el revelado y `'liveEnd'` en el podio (guión propio por tema, conversación con el avatar). En la página pública del PIN no hay curso activo y `reactCharacter` no hace nada.
- **Una clase activa ya no bloquea a quien YA tiene el curso habilitado (dic 2026).** Hasta nov 2026, `pendingGuided` + `RouteLockOverlay` desenfocaban la ruta de todo estudiante del curso apenas un profesor abría una clase. Con varios salones por curso eso bloqueaba a los estudiantes de los otros salones, así que se quitó: `guided.session` antes de unirse solo significa "hay una clase en este curso", no "es tu clase". A ese estudiante le sale el aviso con la casilla del código (`GuidedSessionBanner`).
- ⚠️ **Candado hasta la primera clase en vivo: POR CURSO (`0091` + `0094`, dic 2026).** Hay dos lógicas de apertura y las decide el interruptor `courses.requires_live_to_start` del **curso base** (Admin → Cursos → editar → "🔒 Se abre en la primera clase en vivo"; no se muestra al editar una copia por colegio, que siempre sigue a su curso base):
  - **Marcado (cursos con clase en vivo; por defecto, los de asignatura con tema):** el estudiante no puede usar el curso hasta ENTRAR a una clase en vivo de esa familia (ruta base y copias por colegio) con el código de su profesor; desde ese momento queda habilitado para siempre (no hace falta que la clase termine, y no hay re-bloqueo entre clases).
  - **Sin marcar (cursos habilitados a mano: DCE, GENIA, MOOC…):** el curso se abre apenas el estudiante tiene acceso (`user_courses`), sin ninguna clase en vivo.
  - RPC `live_gate_open(p_course_id)` (0094; usa `has_joined_live_course` de 0091) → `isLiveGateOpen` (`liveClient.js`) → `hasLiveHistory` en `app.jsx` (el nombre quedó, pero significa "el curso está abierto"); al entrar a una clase se marca `true` en el acto. Mientras está cerrado, `waitingFirstLive` desenfoca `<main>` y pinta `FirstLiveLockOverlay`: con una clase activa en el curso trae la casilla del código; sin clase, pide esperar. El perfil y las páginas del piloto clon quedan fuera. Si la consulta falla se reintenta cada 5 s (no se abre el curso por un error). Si `live_gate_open` aún no existe (0094 sin aplicar), `isLiveGateOpen` cae a la regla de 0091 (todos los cursos cerrados).
  - Historia: 0091 cerró **todos** los cursos y dejó bloqueados a los estudiantes de DCE, que nunca tiene clase en vivo. `selectRequiresLiveToStart` (store) sigue sin usarse: la decisión la toma el servidor.
- ⚠️ **Crash al entrar a una clase en vivo si un canal viejo no se limpió a tiempo (sep 2026).** `subscribeSession`/`subscribeParticipants`/`subscribeCourseSessions` (`liveClient.js`) creaban el canal con `supabase.channel(nombre)` directo. Si un mount anterior (otra sesión en vivo, o una navegación rápida entre cursos) dejó un canal con ESE MISMO nombre todavía registrado en el cliente sin que `removeChannel` alcanzara a limpiarlo, `supabase.channel(mismoNombre)` podía devolver una instancia que el cliente ya trataba como suscrita, y el `.on('postgres_changes', ...)` de la nueva suscripción reventaba con `cannot add postgres_changes callbacks... after subscribe()` — el `ErrorBoundary` atrapaba el crash y el estudiante veía "Algo salió mal" y volvía a la ruta anterior al recargar. Arreglado con `freshChannel(nombre)`: antes de crear el canal, remueve cualquier canal existente con ese mismo topic (`supabase.getChannels()` filtrado por `.topic === 'realtime:'+nombre`). Si se agrega un canal nuevo en este archivo, usar `freshChannel` en vez de `supabase.channel` directo.
- ⚠️ **El estudiante se quedaba en pantalla blanca al terminar la clase (sep 2026).** `useGuidedSession` (`liveClient.js`) usaba `fetchActiveSessionForCourse` (que excluye a propósito `status='ended'`, es la consulta pensada para el banner pre-unión) también para seguir la sesión **ya unida**. Apenas el profesor finalizaba, `guided.session` pasaba a `null` en vez de `{status:'ended'}`: `GuidedClassView` (`if (!session || !participant) return null`) dejaba de pintar nada, y el `useEffect` de `app.jsx` que agenda `guided.leave()` a los 5s (para devolver al estudiante al mapa) nunca se disparaba porque esperaba `session.status==='ended'`, que jamás llegaba. Arreglado separando el hook en dos efectos: mientras NO está unido sigue usando la consulta por curso (excluye `ended`, correcta para el banner); apenas hay `participant`, cambia a seguir esa sesión puntual por id con `fetchSession`/`subscribeSession` (sin filtro de estado) — así `'ended'` sí llega y el flujo de vuelta al mapa funciona. De paso deja de correr un segundo poll de 7s redundante (course-scoped) mientras la clase está en curso.
- **Banco de actividades: rompehielos + pausas activas físicas (oct 2026).** 30 actividades de 10 min (15 + 15) sacadas de las guías visuales de CEINFES. Los datos viven en `src/lib/activityBank.js` y las imágenes en `public/actividades/*.jpg` (excluidas del precaché). Se muestran con la sección de lección `{type:'activity', bank, activityId}`: `bank:'ambas'` en el módulo de **apertura** (el profesor elige entre físicas y rompehielos) y `bank:'fisicas'` en el de **pausa activa** (solo físicas); `activityId` es la actividad **por defecto de la ruta** (editable en `CustomModuleModal`: el recuadro 🎲 de arriba muestra el banco completo; la fila del módulo en el editor de ruta muestra la actividad elegida y la abre de un clic). En la Clase en Vivo, `ActivityChooser` (`LiveHost.jsx`) deja cambiarla: la elección va a `live_sessions.activity_choices` (los estudiantes la ven por realtime en `GuidedClassView`) y se recuerda en `profiles.activity_prefs` del profesor para su próxima clase. El estudiante ve imagen + formato + objetivo + paso a paso (`ActivityCard`). `resolveActivity` nunca devuelve vacío: elección → por defecto → primera del banco. Backend: `0069_banco_actividades.sql` (columnas + reemplaza los viejos bloques `reveal` "Banco de actividades rompehielo/físicas" en todos los cursos, cruzando por título). Fuera de la clase en vivo (ruta autodirigida) el estudiante ve la por defecto de la ruta.
  - **Actividad propia (oct 2026):** si ninguna del banco le sirve, el profesor crea la suya (`CustomActivityForm.jsx`: nombre, formato, duración, objetivo, pasos, resultado, imagen opcional — misma forma que las del banco, así el estudiante la ve con `ActivityCard`). Dos alcances: en el **editor de ruta** queda en la sección (`section.custom` + `activityId: 'custom'`) como la por defecto del módulo; en la **Clase en Vivo** solo vale para esa clase y viaja como `{ custom }` en `activity_choices` / `activity_prefs` en lugar de un id. `resolveActivity` resuelve las dos. Sin migración: todo viaja en jsonb que ya existía.
  - ⚠️ La ruta **base** de cada asignatura quedó con "Pendiente" en estos módulos hasta `0081` (0064–0067/0069 solo llenaron una copia por colegio).
- **Resultados del estudiante al final de la clase (nov 2026, `0086`).** Bajo el ranking final, `LiveResults.jsx` (lazy, arrastra `saberGuide.js`) muestra cuántas preguntas acertó y cuántas por competencia. RPC `live_my_results` (solo con la clase terminada, valida `claim_token`); la competencia se deriva en el cliente de `evidencia` + `bank` con `summarizeLiveResults`. Las encuestas no cuentan; una pregunta que nadie respondió tampoco, porque la lista de preguntas de la clase sale de `live_answers`.
  - ⚠️ **`live_answers` es único por participante + `module_id` + pregunta.** Cada ronda numera desde 0: antes de `0086` la ronda final chocaba con la primera, no registraba y no sumaba puntaje. Toda consulta por `question_index` debe filtrar también por módulo.
  - `evidencia` y `bank` se copian al responder desde `course_modules`, así una edición posterior de la ruta no cambia los resultados de una clase ya dada.
  - **Terminar ronda (fase `round_end`, `0087`):** "🏁 Terminar ronda" cierra las preguntas que faltan de ese módulo, sin cerrar la clase: el estudiante ve el ranking y sus resultados de esa ronda (`LiveResults` con `moduleId`), y el profesor sigue con el siguiente paso. Solo si la pone el profesor; el flujo normal de la última pregunta no pasa por ahí. "⏹ Finalizar clase" sí cierra toda la sesión y está siempre visible en la presentación; los resultados solo cuentan lo que se hizo.
  - **Salida:** en la clase guiada ya no hay salida automática a los 5 s: el estudiante vuelve con "Volver a mi ruta", que lo lleva siempre al mapa del curso (`nav('map')` en `GuidedClassView`; antes caía en la página donde estaba al entrar).
- **Colegio de la clase (dic 2026).** Un profesor puede dar el curso en varios colegios (`instructor_institutions`), uno a la vez. En Aula en Vivo elige "🏫 Colegio de esta clase" cada vez (no se recuerda el último) y la clase se crea sobre la versión del curso de ESE colegio (`resolveCourseForStudent(courseId, schoolId)`). ⚠️ Antes se usaba siempre el colegio del perfil: como el código solo deja entrar a una clase de la misma versión del curso del estudiante (0091), los estudiantes de los otros colegios no veían la clase y su curso seguía bloqueado. El admin puede elegir un colegio o la ruta base. En la página del PIN, la cuenta atrás pasó de 15 a 60 s.
- **Celular y PC (nov 2026).** ⚠️ `subscribeSession` lleva un `scope` por consumidor: `freshChannel` tumba el canal con el mismo nombre. Cuando `useGuidedSession` y `LiveQuestionView` seguían la misma sesión a la vez, el segundo dejaba sordo al primero y el estudiante veía "Pregunta 1 de 0". Desde nov 2026, en la vista guiada solo escucha `useGuidedSession` (ver "Carga" abajo). En celular, la presentación del profesor usa una sola fila de botones deslizable con las acciones primero; el tutor (`.xch-root`, bajo 720 px) va más pequeño y los toques atraviesan la figura y el globo, porque tapaba las opciones y tocarlo lo despedía.
- **Carga: salones de ~100 y picos de 2.000 conectados (nov 2026).**
  - ⚠️ **El estudiante NO escucha `live_participants` por realtime.** Cada respuesta cambia un puntaje: si todo el salón escucha, el tráfico crece con el cuadrado (100 estudiantes = ~10.000 mensajes y consultas por pregunta). Su ranking se recarga cuando cambia el paso de la clase (`useStepParticipants` + `liveStepKey`, con un desfase al azar de hasta 1,5 s), más un poll de 5 s en el lobby y de 20 s después. No pierde nada, porque mientras la pregunta está abierta el ranking va congelado. Solo el profesor escucha en vivo, con `throttle` de 1,5 s.
  - **Una sola escucha de la sesión en la vista guiada:** `GuidedClassView` le pasa `session` a `LiveQuestionView`, que así no abre otro canal ni otro poll. La página del PIN sí abre el suyo.
  - El poll de respaldo del estudiante es de 15 s (`LIVE_RESYNC_MS`). El de las encuestas, 4 s.
  - **Prueba de carga:** `scripts/stress-live.mjs` simula salones con su profesor y estudiantes por PIN. Escribe en la base de datos: usar un curso de prueba y, mejor, un proyecto de staging.
  - **Plan de Supabase:** Pro con el tope de gasto activado deja solo **500 conexiones realtime** (cada estudiante con sesión abierta ocupa una, esté en clase o no) y 500 mensajes/s. Para los picos de 2.000 hay que desactivar el tope (10.000 conexiones, 2.500 msg/s) y subir el servidor durante la semana.
  - **Varios salones del mismo curso en vivo a la vez:** resuelto con el código (`0091`, ver "Ingreso del estudiante"). Probado con `scripts/test-migraciones/run-live-codigo.mjs`.
  - ⚠️ **Límite de inicios de sesión por IP:** Supabase permite por defecto 30 cada 5 min por IP (Authentication → Rate Limits). Un salón entero entra desde la red de su colegio (una IP): hay que subirlo antes de cada lanzamiento grande y para la prueba de carga.
  - **Prueba de carga con cuentas:** `scripts/prueba_carga_setup.sql` crea el colegio y el curso de prueba, el profesor y 2.000 estudiantes (`carga.est0001…`); `prueba_carga_limpieza.sql` lo borra.
- **Informe de cierre (ago 2026).** Tras finalizar la clase (podio), el profesor puede abrir "📄 Generar informe de cierre" (`ClosingReport` en `LiveHost.jsx`): un documento con el ranking final (misma fuente que el podio, `fetchParticipants`) y un cuadro de **comentarios generales de la sesión** que edita y guarda con `saveLiveClosingNotes` (`liveClient.js`) → columna `live_sessions.closing_notes` (`0061_live_session_closing_notes.sql`). ⚠️ Sin RPC nueva: el host ya puede escribir directo su propia fila de `live_sessions` (policy `ls_host_all` de 0022, `for all using/with check host_id = auth.uid()`), así que el guardado es un `update` normal. Se imprime con `window.print()` + `@media print` scoped a `#live-report-print`, mismo patrón que el acta de cierre (§12) y la tabla de efectividad (§13) — pero **sin** depender de `cloneShared.jsx`: ese archivo es del piloto clon temporal (pensado para borrarse de una pieza), así que el informe de cierre trae su propio CSS de impresión inline en `LiveHost.jsx` en vez de importar de ahí. El informe se genera **en el momento** (mientras la sesión sigue en memoria en `Control`); no hay pantalla para revisitar sesiones pasadas — si el profesor sale del panel sin generarlo, se pierde.

### 9. Avatar del estudiante (cursos temáticos)

Cada persona arma **su propio personaje** para los cursos con tema inmersivo. Backend: `0046_avatar_config.sql` (aditiva; correr manual en SQL Editor).

- **Dónde vive:** `profiles.avatar_config` (jsonb) — NO en la matrícula ni en `course_progress`. Por eso el avatar es **el mismo en todos los cursos** de esa persona. Se mapea a `user.avatarConfig` en `main.jsx` y `login.jsx` (ambos hacen `select('*')`, así que la columna llega sola). Si la migración no está aplicada queda `null` y toda la función desaparece sin errores.
- **El kit** (`src/lib/avatarKit.jsx`) es la fuente única. El arte viene de **DiceBear**, estilo **«Big Smile»** (*Custom Avatar* de Ashley Seo). Motor `@dicebear/core` (MIT) + definición `@dicebear/styles/big-smile.json`. **Todo se genera en el cliente**: no hay llamada de red ni servicio externo.
  - ⚠️ **El arte es CC BY 4.0: el crédito es OBLIGATORIO** donde se muestren los avatares. Vive en la constante `AVATAR_CREDIT` y se pinta al pie del estudio. Si algún día se cambia de estilo, revisar la licencia del nuevo en https://www.dicebear.com/licenses/ (varios son CC0 y no exigen nada; otros sí).
  - Los catálogos (`HAIRS` 13, `EYES` 8, `MOUTHS` 8, `ACCESSORIES` 8) y las paletas (`SKIN_COLORS`, `HAIR_COLORS`, 8 cada una) se **derivan de la propia definición** del estilo: al actualizar DiceBear, las variantes nuevas aparecen solas en el editor (solo hay que ponerles nombre en `LABELS`). Los `FRAMES` sí son curados a mano.
  - `avatarDataUri(cfg, expression)` genera el SVG y lo devuelve como data-URI, con **caché en memoria** (400 entradas): el editor pinta decenas de miniaturas y las repide en cada cambio. Se renderiza con `<img src=dataUri>` y no inline, para que React solo difunda un string y no haya choque de ids entre SVGs.
  - `normalizeAvatar` valida contra los catálogos: cualquier id desconocido (config vieja, JSON manipulado) cae al default y el avatar guardado nunca puede romper el render.
  - ⚠️ El encuadre (`FRAMING = { scale: .74, translateX: 2, translateY: -3 }`) encoge y recentra la cabeza para que quepa entera en el círculo del marco — en Big Smile llena el lienzo y va descentrada. **Al cambiar de estilo hay que recalibrarlo** (probar también los peinados altos: `froBun`, `bunHair`, `mohawk`).
- **Cuerpo y rangos (`src/lib/avatarBody.jsx`):** ningún estilo de DiceBear trae armaduras ni progresión, así que **el cuerpo es arte nuestro** (SVG plano, para casar con Big Smile) y la cabeza se incrusta encima como `<image>` con el data-URI del kit (modo `'full'`, sin el recorte circular del retrato).
  - `RANKS` (en `avatarKit.jsx`, para que `avatarBody` pueda importarlo sin ciclo) define 5 rangos: Aprendiz → Explorador → Especialista → Maestro → Leyenda, cada uno con su metal, aro, aura y emblema. `rankFromLevel(level)` agrupa de a dos los 9 niveles de `LEVELS`.
  - **Se lee de dos formas según el tamaño**, misma configuración: en pequeño (insignia 44px, conversación 96px) el rango va en el **marco** del retrato (`<Avatar rank>`: metal del aro, aura, emblema); en grande (perfil, celebración) va la **armadura** del cuerpo entero (`<AvatarBody rank>`). Un cuerpo entero a 44 px sería ilegible.
  - ⚠️ Lienzo del cuerpo 200×280 con referencias fijas: cabeza en x 38..162 / y 0..124 (la barbilla del estilo cae ~y 108), hombros en y 122, cintura y 212. Al agregar piezas o cambiar de estilo de cabeza hay que recalibrar esos números o el cuello queda desproporcionado.
  - El disparador es el **nivel del curso activo** (`calcLevel(xp)`), así que el rango cambia al cambiar de curso — es deliberado: es "tu rango en este curso". El avatar en sí (cara, pelo, color) sí es el mismo en todos.
  - **Marca CEINFES (`CeinfesMark`):** emblema naranja (`#EC671A`, Naranja Evolución del brandbook) en el pecho izquierdo, **en la misma posición en los 5 rangos** (`x 76, y 152, size 15`) para que la marca se reconozca sin importar el nivel. Cambia solo el acabado según el material: `finish="cloth"` (parche cosido, rangos 1–2) y `finish="metal"` (chapa remachada con el aro del metal del rango, 3–5). ⚠️ El logo es un **wordmark** y a 15 px sería una mancha, así que el emblema lleva una **flecha ascendente geométrica** — se compararon el flick literal del logo y tres variantes a 96/40/22/14 px y es la única que sigue leyéndose al tamaño real. No sustituirla por un trazado fiel del logo sin volver a comprobarlo a 14 px.
- **Expresiones:** `idle | happy | sad | wow | proud | oops` (las dos últimas, nov 2026, para la reacción en la clase en vivo: acierto `wow`→`proud`, error `sad`→`oops`), en `EXPRESSION_PATCH`. Big Smile trae ojos y bocas con nombre semántico (`cheery`, `sad`, `starstruck`, `openSad`, `kawaii`…), así que las expresiones se leen con claridad. Esa constante es la única palanca para ajustarlas.
- **Peso:** el chunk `AvatarStudio` pesa ~250 KB (51 KB gzip) por la definición del estilo. Va **lazy** y está excluido del precaché del service worker (`globIgnores` en `vite.config.js`), igual que las ilustraciones de los tutores: solo lo descarga quien entra a la pestaña.
- **Descartado (jul 2026):** avatares 3D tipo Meta. Ready Player Me —la única opción gratuita con ese look— cerró el 31 de enero de 2026; los reemplazos (Avatar SDK) son comerciales, basados en selfie y exigen tratar datos biométricos. Ninguna librería JS libre produce avatares realistas.
- **Dónde se edita:** pestaña "Mi avatar" en `profile.jsx` → `AvatarStudio.jsx` (lazy). La pestaña **solo existe** si `selectHasThemedCourse` (estudiante con acceso activo a un curso con `theme`); sin eso el perfil se renderiza exactamente como antes — por eso el curso de DCE en producción no se ve afectado.
- ⚠️ `selectThemedCourses` devuelve un array nuevo en cada llamada: **no pasarlo a `useStore`** (con `useSyncExternalStore` una referencia nueva por lectura hace bucle infinito). Para UI, derivarlo con `useMemo` desde `courses`/`userCourses`, o usar `selectHasThemedCourse`, que devuelve booleano.
- **No reemplaza la foto de perfil:** `profiles.avatar` (Storage, `updateAvatar`) sigue siendo la foto institucional; el avatar es el personaje del curso. Conviven.
- **Conversación tutor ↔ avatar:** `CharacterFloat` (`CharacterBubble.jsx`). El avatar del estudiante entra por el lado OPUESTO al tutor —cuerpo entero con su armadura— **siempre que el tutor esté en escena**, tenga o no guión: en **conversación** se turnan la palabra (el globo del que escucha se apaga) y en **monólogo** acompaña en silencio, reaccionando solo con la expresión (`listeningExp`, derivada del `mood`). Antes solo salía en los momentos con guión y por eso casi nunca se veía — el 90% de las apariciones del tutor son monólogos. Los guiones viven en `characters.jsx` → `dialogues` por tema (`getDialogue(theme, ctx, nombre)` resuelve `{nombre}`), con `exp` opcional por turno para la expresión del avatar.
  - **Un contexto se juega como conversación con solo tener guión** en `dialogues`; agregar un momento nuevo es escribir el guión y disparar `reactCharacter('<ctx>')`. Un contexto puede tener **varias versiones** —`[[…],[…]]`— y `getDialogue` elige una al azar, para que los frecuentes no suenen siempre igual.
  - Momentos actuales y de dónde salen: `welcome` y `comeback` (≥3 días sin entrar) los detecta el propio componente con `localStorage` (`experia:char-welcome:<id>`, `experia:char-visit:<id>`); `rankUp` compara el rango contra `experia:char-rank:<id>`; `milestone` (cada 3 módulos) y `struggle` (dos fallos seguidos) usan contadores internos; `perfect` (100% en un reto) sale de `recordAttempt`; `badge` de `completeNode` (que ahora **devuelve `{ badge }`** para que quien lo llama elija la reacción); `avatarCreated` de `AvatarStudio` al primer guardado; `liveStart`/`liveEnd` de `LiveQuestionView`; `routeComplete` de lesson/challenges.
  - ⚠️ Prioridad al completar un nodo: `routeComplete` > `badge` > `moduleComplete`. En retos NO se dispara `moduleComplete`, para no pisar la reacción de desempeño que `recordAttempt` acaba de lanzar.
  - **Sin avatar creado → nada de esto ocurre**: el tutor invita una vez a crearlo con un botón que lleva a `#/profile/avatar` (deep link nuevo: `profile.jsx` lee `nodeId === 'avatar'` para abrir la pestaña).
  - ⚠️ El `--xch-ratio` del tutor sale del recorte de su ilustración; la figura del estudiante **pisa esa variable** con `0.714` (lienzo 200×280 de `avatarBody`). Si se pasa `vars` sin sobrescribirla, el avatar se dibuja pequeño y descolgado.
  - **Tamaños** (`--xch-h` en `styles.css`): tutor `clamp(300px, 64vh, 580px)`, avatar `clamp(240px, 50vh, 450px)`. El avatar va deliberadamente **más bajo**: es de cabeza grande (chibi) y a igual altura su cabeza duplica a la del tutor y desequilibra la escena.
- **En la Clase en Vivo Guiada:** `LiveQuestionView` acepta una prop opcional `avatar` que **solo pasa `GuidedClassView`** (ahí el estudiante tiene sesión). Aparece en el lobby, al enviar la respuesta, en el revelado —con expresión `happy`/`sad` según el resultado— y en el podio (`wow` si quedó en el top 3). Se carga con `React.lazy` desde `components/LiveAvatar.jsx`.
  - `LivePlay.jsx` (`#/live`) ya no muestra la clase (desde `0091` solo lleva al curso con el código), así que el avatar sale siempre por `GuidedClassView`.
- **Fuera del perfil:** `AvatarChip` (`components/AvatarChip.jsx`) muestra el avatar con su rango en la cabecera y lleva a la pestaña de edición. `Header.jsx` lo carga con `React.lazy` y solo lo monta si hay tema activo **y** avatar creado — así el kit nunca entra al bundle principal.
- ⚠️ **Precaché:** los chunks del avatar (`avatarKit-*`, `avatarBody-*`, `AvatarStudio-*`, `AvatarChip-*`) están excluidos en `vite.config.js` → `globIgnores`. Si Vite renombra o divide esos chunks hay que actualizar la lista, o el precaché del service worker crece ~250 KB para todos los usuarios.

### 10. Código presencial (bloquear un paso hasta activarlo en clase)

Candado **opcional por nodo** (aplica a cualquier `course_modules.type`, no es un `challenge_type` nuevo): marca `requires_presence_code = true` y el estudiante no puede ver el contenido de ese módulo/reto hasta ingresar un código corto que el instructor genera y dice en voz alta en clase. Pensado para asegurar que esa parte puntual de la ruta se resuelva estando físicamente presente. Backend en `0039_presence_gate.sql` + `0040_gate_module_content_server_side.sql` (ejecutar ambas, en orden, manual en SQL Editor).

- **Marcar el nodo:** en el editor de ruta (`InstructorRouteEditor.jsx`), cada fila de módulo tiene un botón-candado que alterna `requiresPresenceCode`; con el candado activo y el módulo ya publicado aparece un botón "🔑 Código" que abre un modal para generarlo.
- **Generar el código (profe, en clase):** `generatePresenceCode(moduleId)` → RPC `generate_presence_code`, solo instructor/admin. Desactiva el código anterior de ese módulo e inserta uno nuevo de 6 dígitos en `presence_gates` — **sin vencimiento** (0042; antes expiraba a 3h, `expires_at` ahora es NULL). Mismo patrón anti-trampa que Modo Aula en Vivo (§8): el código en texto plano solo se devuelve al host, `presence_gates` no tiene policy de select pública.
- **Canjearlo (estudiante):** el gate (`PresenceGate` en `ui.jsx`, insertado al inicio de `LessonView`/`ChallengeView`) llama `redeemPresenceCode(moduleId, code)` → RPC `redeem_presence_code` (SECURITY DEFINER), que valida el código en el servidor y, si coincide, hace upsert idempotente en `presence_unlocks`. Una vez desbloqueado queda desbloqueado (se carga en `unlockedPresenceModules` vía `loadStudentSession`, igual que `completed`/`badges`).
- **La entrega final (Grid / cargar documentos) también respeta el código:** `Grid.jsx` inserta el mismo `PresenceGate` sobre el módulo `final_delivery` cuando este tiene `requiresPresenceCode` (antes solo se gateaba por el taller `requires_workshop`). Si la entrega usa código, el código **reemplaza** la lógica del taller (`workshopEnabled = finalUsesCode || …`). También aplica el bloqueo por gate anterior (`isBlockedByPresence`).
- **`final_delivery` es un paso más de la cadena (jul 2026):** antes `nodeStatus` exigía **TODOS** los módulos completos para la entrega (`others.every(done)`) y la cadena secuencial **saltaba** el final_delivery (usaba `others`), así que un módulo después de la entrega no la exigía. Ahora `nodeStatus` usa una única cadena sobre la lista COMPLETA: cada módulo pide sus `req` explícitos o, por defecto, el **módulo anterior en el orden** (incluida la entrega) — así **la entrega bloquea el módulo siguiente** como cualquier paso. `Grid.jsx` calcula `routeComplete` (habilitar el cargue) solo sobre los módulos **antes** de la entrega (`modsBeforeFinal`).
- **La entrega se completa al APROBARLA (no al enviarla), y NO genera certificado (jul 2026):** enviar la entrega NO la marca completa — el módulo siguiente queda bloqueado hasta que el instructor **apruebe** la entrega. La finalización se hace en la sesión del ESTUDIANTE: un `useEffect` en `map.jsx` detecta una submission con `status==='approved'` del propio usuario y llama `completeNode(finalMod.id)` (completeNode escribe en el `course_progress` del estudiante; el instructor no puede escribirlo). Idempotente. ⚠️ Sin realtime en submissions: el estudiante ve el desbloqueo tras recargar. El diploma **ya no se emite en el Grid**: el bloque `status==='approved'` solo muestra confirmación (antes `CertificatePage` → `issueCertificate`). El certificado lo emite **solo** el nodo `certificate` → `CourseCertificatePage` al 100% (`maybeIssueCourseCertificate`). `CertificatePage` en Grid.jsx quedó como código muerto.
- **Bloquea "de ahí en adelante" (no solo el nodo puntual):** `nodeStatus` (store.jsx) recibe `unlockedPresenceModules` y usa el helper `isBlockedByPresence` — si algún módulo ANTERIOR en el orden exige código y el estudiante no lo desbloqueó (ni completó, que implica haberlo desbloqueado), TODOS los nodos posteriores quedan `locked` en el mapa. El módulo gateado NO se bloquea a sí mismo (debe abrirse para ingresar el código). Cierra el hueco de cuando los módulos no forman cadena estricta de requisitos (p. ej. todos dependen solo del primero) y el gateado se saltaba. Callers de `nodeStatus` que pasan el nuevo arg: `map.jsx` (×2) y `games.jsx`. Además, `LessonView`/`ChallengeView` llaman `isBlockedByPresence` para cerrar el acceso por **enlace directo** a un nodo posterior (muestran "Paso bloqueado → Volver al mapa"). Solo frontend, sin migración.
- **El contenido en sí también se oculta en el servidor (0040), no solo en la UI:** los tres puntos donde el estudiante carga `course_modules` (`loadStudentSession.js`, `switchCourse`, `loadCourseModules`) usan la RPC `get_course_modules_for_student` en vez de `select('*')` plano — esa RPC vacía `content`/`challenge_data` de cualquier módulo gateado que el usuario no tenga en `presence_unlocks`, así que el candado no se puede saltar leyendo la respuesta de red en DevTools. `redeemPresenceCode` vuelve a llamar la RPC tras un canje exitoso para traer el contenido real. El editor de instructor sigue leyendo `course_modules` directo (necesita el contenido completo siempre).

### 11. Análisis de ítems (analítica de pruebas)

Le devuelve al instructor evidencia sobre **sus propias pruebas** — que es el contenido del
curso de DCE aplicado a la plataforma misma. Backend: `0048_analytics_capture.sql` (captura,
ya corrida) + `0049_analytics_rpcs.sql` (agregación). Plan completo y decisiones en
`Experia-Plan-Analitica.md`.

- **Captura (0048).** `challenge_attempts` gana `course_id`/`module_id`/`attempt_no`, y un
  trigger `assign_challenge_attempt_no` asigna el número de intento en el servidor.
  `recordAttempt` ya **no descarta el segundo intento**. `quiz_attempt_answers` guarda una
  fila por pregunta **con la opción elegida** (`recordQuizAttemptAnswers`) — eso es lo que
  habilita el análisis de distractores. `quiz_attempts` sigue siendo solo el agregado.
- **Id estable por pregunta.** `QuizCreatorModal` asigna `id: q_<8 hex>` a cada pregunta y lo
  conserva al editar el texto; los quizzes viejos lo reciben al abrirlos en el editor. Sin
  eso, corregir una tilde partía el histórico del ítem en dos.
- **Agregación (0049).** Cinco RPC `security definer` que exigen instructor/admin y acotan la
  muestra con `analytics_visible_students()` (institución, mismo criterio que 0029):
  `analytics_module_answers`, `item_analysis`, `analytics_course_modules`,
  `analytics_raw_answers`. Métricas: dificultad `p`, discriminación `D` (cuartil alto −
  cuartil bajo), punto-biserial corregida y distractores con cuántos del cuartil alto los
  eligieron.
- ⚠️ **Todo se calcula sobre el PRIMER intento.** Mezclar reintentos infla la dificultad y
  destruye la discriminación (quien repite ya vio la respuesta). La evolución 1→2 va aparte
  en `retry_recovery`. Si se toca esta zona, no "arreglar" eso promediando todos los intentos.
- ⚠️ **Bajo 10 estudiantes, `D` y `r_pb` vuelven `NULL`** y la UI dice "muestra insuficiente".
  Nunca convertirlos en `0`: un cero se lee como hallazgo.
- ⚠️ En las RPC, las columnas de `RETURNS TABLE` son parámetros OUT visibles dentro del
  cuerpo: toda referencia a `student_id`/`item_id`/`correct`… va **calificada** o la función
  falla por ambigüedad.
- **Pantalla:** `InstructorItemAnalysis.jsx` (page `instructor-items`, sidebar de instructor y
  admin). Selector colegio → curso → reto; la lista de cursos incluye los **forks por
  colegio**, porque los intentos de esos estudiantes caen en los `module_id` del fork. Exporta
  a xlsx (análisis y respuestas crudas) con `await import('xlsx')`.
- **Legado.** Si un módulo aún no tiene filas en `quiz_attempt_answers`, `item_analysis` cae a
  `challenge_attempts.questions`: da dificultad y discriminación, no distractores. Nunca mezcla
  los dos orígenes, para no contar dos veces el mismo intento. `challenge_attempts.area` quedó
  **obsoleta** para segmentar (se conserva por los datos históricos): la analítica va por curso.
- ⚠️ `InstructorStats.jsx` **no** se migró: sigue calculando en el navegador sobre las 300
  filas de toda la plataforma que trae `sessionData.js`, y agrupa las preguntas por su texto.
  Sus números son una muestra arbitraria, no el total.

### 12. Acta de cierre (`closing_record`)

Tipo de módulo nuevo (`course_modules.type = 'closing_record'`) para el cierre del curso con
un grupo: el tutor confirma la asistencia contra un listado, agrega observaciones y genera el
acta en PDF. Backend: `0050_closing_record.sql` (ejecutar manual en SQL Editor).

> **Recordatorio de dominio:** esto es formación docente — el "estudiante" de la plataforma
> **es un docente** en formación, y el instructor es su tutor. Por eso el acta de cierre es un
> documento que también le pertenece al estudiante, no solo un trámite del tutor.

- **Quién hace qué:** el **admin** carga el listado, el **tutor** diligencia y cierra el acta,
  el **docente-estudiante** la ve y la descarga. Es el único módulo con esa división.
- ⚠️ **El nodo aparece en la ruta del estudiante y se completa cuando el tutor CIERRA el acta**
  (`status='final'`), con el mismo patrón que la entrega aprobada: un `useEffect` en `map.jsx`
  llama `completeNode` en la sesión del estudiante (el instructor no puede escribir en su
  `course_progress`). **Si el tutor nunca la cierra, el nodo siguiente y el certificado del
  grupo quedan bloqueados** — es el comportamiento pedido, pero es la primera causa a revisar
  si aparece un grupo trabado al final de la ruta. Sin realtime: el estudiante lo ve al recargar.
- **El estudiante solo ve actas CERRADAS**, y en modo lectura: la policy
  `closing_records_student_read` (0050) exige `status='final'` y matrícula en el curso (o en su
  curso padre, porque el acta suele vivir en el fork del colegio). Un borrador a medio
  diligenciar no sale de manos del tutor. Ve el acta **completa** del grupo — es un documento
  institucional que todos firman.
- **"Grupo" = curso + colegio.** Tanto el listado (`course_roster`) como el acta
  (`closing_records`) llevan `institution_id`; el mismo curso en dos colegios tiene dos actas.
  Índice único `(module_id, coalesce(institution_id, …))`.
- **Listado — lo carga el ADMIN**, no el tutor: Admin → Cursos → menú de la fila → "Listado de
  asistentes (acta)". Excel con columna `Nombre` obligatoria (+ `Documento`, `Correo`); acepta
  `Nombres`/`Apellidos` por separado. Guardar **reemplaza** el listado de ese curso/colegio.
  No son necesariamente usuarios de la plataforma — por eso es una tabla propia y no las
  matrículas.
- **Diligenciar — el TUTOR**: editor de ruta → botón `📋 Diligenciar` en la fila del módulo
  (`page 'closing-record'`, `nodeId` = id del módulo). Requiere que la ruta esté **publicada**
  (el módulo necesita su UUID real). La misma página sirve al estudiante en modo lectura
  (`isStudent` en `ClosingRecord.jsx`); él no carga `course_roster` — no tiene permiso ni lo
  necesita, porque el acta guarda su propia copia de los asistentes.
- `closing_records.entries` es un **snapshot** del listado al diligenciar: recargar el Excel
  después no altera un acta ya diligenciada.
- **Cerrar el acta** (`status='final'`) la congela: el trigger `guard_finalized_closing_record`
  rechaza cualquier update posterior salvo de un admin.
- **PDF por `window.print()`** + `@media print`, igual que los certificados (`CertPage`,
  `CourseCertificatePage`). No hay librería de PDF en el proyecto y no hacía falta agregarla.
  Solo `#acta-print` queda visible al imprimir.
- `loadCourseRoster` resuelve el **fork**: si el curso es la copia del colegio, cae al listado
  cargado sobre el curso padre. Sin eso, un acta en un fork no encontraría nunca su listado.

### 13. Modo clon (piloto TEMPORAL — estudiante clon / tutor clon)

Piloto de dos funcionalidades que después **migran a otra plataforma**: el docente
marca la **asistencia de sus alumnos de colegio** y captura la **tabla de
efectividad** de la sesión. Backend: `0051_clone_role.sql` (correr manual en SQL
Editor). Toda la zona está pensada para **borrarse de una pieza** cuando el piloto
termine.

- ⚠️ **NO es un rol de base de datos.** El enum `user_role` no se tocó: en Postgres
  un valor de enum **no se puede eliminar nunca**, y agregarlo obligaría a revisar
  `is_instructor()`, `is_admin()` y todas las policies que comparan
  `role='student'/'instructor'` (user_courses, live_*, presence_*, closing_records,
  submissions…). El "rol clon" es una **variante de interfaz**:
  `profiles.ui_variant = 'clone'`. Los permisos siguen siendo los de
  student/instructor; lo único que cambia es lo que pinta el frontend. Desmontarlo
  = borrar la columna y las cuatro tablas.
- **Quién ve qué:** el **tutor clon** (instructor) suma "Grupos y listados"
  (`clone-groups`) a su menú normal. El **estudiante clon** (docente) ve un menú
  propio: *Mi ruta de formación* (su `map` tal cual, sin cambios), *Marcar
  asistencia* (`clone-attendance`), *Tabla de efectividad* (`clone-effectiveness`)
  y *Perfil*. Se asigna desde AdminUsers → menú de la fila → "Activar modo clon".
- **"Grupo" = los alumnos de colegio de UN docente.** El tutor crea el grupo, le
  asigna un docente (`clone_groups.teacher_id`) y le carga el listado por Excel
  (`clone_group_students`). El docente **no edita** el listado: solo marca
  asistencia sobre él. Los alumnos **no son usuarios de la plataforma** — misma
  razón por la que `course_roster` es tabla propia (§12).
- ⚠️ **No confundir con el acta de cierre (§12).** Aquel listado lo carga el
  **admin** y es la lista de los **docentes** del grupo de formación; este lo carga
  el **tutor** y es la lista de los **alumnos de colegio** del docente. Son tablas
  distintas a propósito.
- **Asistencia:** una acta por grupo y fecha (índice único). `entries` es un
  **snapshot** del listado al diligenciar: recargar el Excel después no altera un
  acta ya hecha. Cerrarla (`status='final'`) la congela vía trigger. El PDF sale por
  `window.print()` + `@media print`, igual que los certificados y §12.
- **Tabla de efectividad:** dos momentos por sesión (*Exploro mis competencias* /
  *Desarrollo mis competencias*), cada uno con su total de estudiantes y sus
  preguntas (letra correcta + conteos A/B/C/D). Captura por formulario **o** por
  importación de Excel (plantilla descargable); exporta a xlsx e imprime informe.
  - **Unidad trabajada** (`clone_effectiveness.unit_label` + `unit`, 0054):
    botones con las unidades del plan del grupo (§ tablero de unidades). El
    informe impreso lleva un bloque con la unidad y **sus datos** (ejes
    articuladores, cobertura/prioridad/nivel, indicaciones del tutor); el xlsx
    lleva unidad, ejes y nivel en su encabezado. Sin plan cargado cae a un campo
    de texto: el docente no puede quedar bloqueado por algo que depende de su
    tutor.
  - ⚠️ **Ambas columnas son un SNAPSHOT**, no una referencia: `unit_label` guarda
    el texto (no un índice ni un id) y `unit` una copia de los datos de esa
    unidad. `clone_unit_plans.units` es un jsonb que el tutor reemplaza entero al
    recargar el plan — un índice apuntaría a otra unidad tras un reordenamiento, y
    releer los datos al imprimir haría que un informe cerrado mostrara unos ejes
    distintos de los que se trabajaron. Mismo criterio que `entries` en las actas.
- **Informe final descargable (ago 2026).** Lo que imprime `CloneEffectiveness`
  (`#clone-print`, botón "🖨️ Descargar informe final") ya no es solo la tabla:
  es un documento de cuatro bloques — **asistencia · tabla de efectividad ·
  recomendaciones · tareas**. El xlsx (`⬇ Exportar Excel`) lleva lo mismo en
  hojas aparte. No hay tabla nueva en la BD ni migración: el informe se arma en
  el navegador con lo que ya está guardado.
  - **Asistencia:** se trae del acta de `clone_attendance`, no se vuelve a
    capturar. Se resuelve en este orden: la vinculada (`attendance_id`) → la del
    mismo `session_date` → la más reciente. El informe siempre imprime **la
    fecha del acta**, para que no se confunda con la de la sesión. ⚠️ Al guardar,
    `attendance_id` se vincula a **esa misma** acta (antes era siempre la más
    reciente, que podía ser de otro día).
  - **Recomendaciones = preguntas por DEBAJO de la efectividad de la sesión;
    tareas = las que quedaron por encima** (un empate exacto cuenta como tarea).
    El segundo módulo se titula **"¿Qué evalúa?"** en el documento y en el xlsx
    (la hoja va como `Qué evalúa`: Excel no admite `?` en el nombre); en el
    código y en la rejilla la columna sigue siendo `tarea` / `t`.
    ⚠️ El umbral es la efectividad de la **sesión**, no la del momento: las dos
    listas tienen que medirse con la misma vara. Las preguntas con
    `aplicada:false` no entran en ninguna de las dos.
  - **El texto de cada ficha sale de la rejilla académica**
    (`src/lib/rejillaTareas.json`), generada del Excel *Tareas y
    recomendaciones* con `node scripts/build-rejilla.mjs` (la copia fuente del
    libro se versiona en `scripts/data/`). El cruce es por
    **unidad + momento + número de pregunta**, y la lógica pura vive en
    `src/lib/tareasRecomendaciones.js`. Cada ficha imprime, además del texto,
    su **componente**, su categoría y su dificultad. El **eje articulador de la
    rejilla se quitó del informe** (agosto 2026) por pedido del piloto: sigue
    en los datos (`it.eje`), solo no se pinta. No confundirlo con los *ejes
    articuladores de la unidad*, que vienen del plan del tutor y sí salen en el
    recuadro de la unidad.
    ⚠️ Los textos largos y repetidos (recomendación, eje, componente) van
    **deduplicados** en el JSON: las filas apuntan por índice a los arrays
    `recomendaciones` / `ejes` / `componentes`. Al agregar una columna de ese
    tipo, seguir el mismo patrón. Un `0` suelto en una celda de la rejilla es
    una casilla sin diligenciar, no un valor: el script lo guarda vacío.
  - ⚠️ **Una rejilla por materia: Química (`rejillaTareas.json`) y Sociales
    (`rejillaSociales.json`, nov 2026).** `materiaDeGrupo(group.name)` elige
    cuál cargar leyendo el NOMBRE del grupo ("Décimo A - Sociales - ZCS");
    sin materia en el nombre ("ONCE", "Décimo A - JM") se asume Química, y una
    materia sin rejilla (Matemáticas…) no carga ninguna. `clone_groups` no
    tiene columna de materia: al crear grupos, **ponerla en el nombre**, o el
    informe les mostrará la rejilla de Química.
    - Se generan con `node scripts/build-rejilla.mjs [quimica|sociales]` desde
      `scripts/data/tareas-y-recomendaciones.xlsx` y
      `scripts/data/rejilla-sociales.xlsm`. La de Sociales no trae Componente
      ni Tarea en la hoja `Rejilla_Para_Plataforma`: el script los completa
      desde las hojas "UNIDAD N" ("Código Componente", "Texto Tareas").
  - ⚠️ **La unidad se cruza por NÚMERO, no por texto**: el título del plan es
    libre ("Unidad 3. Estequiometría") y nunca coincide letra a letra con el de
    la rejilla ("UNIDAD 3"). Si el tutor no numeró el título, se cae a la
    **posición** de la unidad en el plan. Sin unidad elegida el informe se
    imprime igual, con las preguntas clasificadas y un aviso de que faltan los
    textos — el docente nunca queda bloqueado.
  - La rejilla trae también el momento **`aplico`**, que hoy no existe en la
    tabla de efectividad (solo hay dos momentos): queda en los datos por si el
    piloto lo agrega. Una pregunta que la rejilla no tiene (el docente agregó
    una 16 donde el libro llega a 15) **sí se lista**, con la ficha vacía.
  - **Peso:** el JSON (~60 KB) va en su propio chunk por `import()` dinámico y
    está excluido del precaché (`globIgnores` en `vite.config.js`), igual que
    los chunks del avatar.
  - **Marca CEINFES en el documento.** Logo, filete tricolor, título y fichas de
    contexto los pone `PrintDocHeader`; cada bloque lleva su color de marca con
    `PrintSection` (1 asistencia = Azul Pensamiento · 2 efectividad = Morado
    Formación · 3 recomendaciones = Naranja Evolución · 4 tareas = Verde
    Transformación) y el pie es `PrintDocFooter` — los tres en `cloneShared.jsx`,
    reutilizables por los otros documentos del piloto.
    - ⚠️ **Los colores del documento son hex LITERALES (`BRAND`), no variables
      CSS.** `--purple` cambia con `data-accent` y toda la paleta cambia en modo
      oscuro; un informe impreso no puede depender de eso. Por la misma razón el
      logo va sin la clase `logo-img` (que lo invierte a blanco en modo oscuro).
    - ⚠️ **`print-color-adjust: exact` en `PRINT_CSS` es obligatorio**: sin él
      los navegadores descartan fondos y filetes y el informe sale en gris.
- ⚠️ **Todo el cálculo vive en `src/lib/effectiveness.js`** (funciones puras, sin
  React ni Supabase). Las páginas solo capturan y pintan — **no reimplementar
  fórmulas en la UI**. `clone_effectiveness.sections` = lo capturado;
  `summary` = lo calculado con `buildSummary()`, recomputado en **cada** guardado:
  es una foto para reportes/exportación, nunca la fuente de verdad.
  Reglas que suelen malinterpretarse:
  - **VALOR es dificultad, no desempeño**: 3 = pocos acertaron, 1 = casi todos.
    No confundirlo con el P.E.P.
  - Una pregunta con `aplicada:false` se **excluye por completo** del promedio —
    nunca cuenta como cero (bajaría la efectividad artificialmente).
  - Si la suma de los 4 conteos ≠ total de estudiantes, es **error de captura**: se
    señala en rojo, no se corrige solo.
  - La efectividad de la sesión promedia **solo los momentos aplicados**; con uno
    solo se reporta ese. Sin ninguno, `reportable=false` y no deja guardar.
- **Guards:** las páginas del piloto están en `CLONE_PAGES` (store) y `app.jsx` las
  **exceptúa de los guards de curso/área** — viven al lado de la ruta de formación,
  no dentro de ella. Sin eso, un docente clon sin matrícula resuelta quedaría
  atrapado en la selección de curso.
- **Tablero del plan de unidades (`clone_dashboard`, 0052).** Tipo de módulo nuevo
  para el **último paso** de la ruta del producto sustituto: el docente ve, de solo
  lectura, en qué **orden** debe trabajar las unidades del **libro físico** con sus
  alumnos y los **ejes articuladores** de cada una. Lo carga el **tutor**.
  - ⚠️ **El plan cuelga del GRUPO (`clone_unit_plans.group_id`, único), no del
    módulo ni del curso.** Cada docente lleva su propio ritmo con el libro, que es
    justo lo que `clone_groups` modela. El módulo de la ruta es solo la puerta: si
    el docente tiene varios grupos, elige cuál mirar. Por eso el mismo módulo
    publicado una sola vez sirve a todos los docentes con planes distintos.
  - **Dónde se carga:** tutor → "Grupos y listados" → `📚 N unidades` en la fila del
    grupo (`UnitPlanModal` en `CloneGroups.jsx`). Filas a mano (subir/bajar, el
    **orden del array ES el orden**) o Excel (`Unidad`, `Cobertura`, `Prioridad`,
    `Nivel`, `Ejes` separados por coma, `Notas`) con plantilla descargable. Los ejes
    son **texto libre**, no un catálogo cerrado — no hay un listado oficial estable
    al que amarrarlos.
  - **Cobertura / prioridad / nivel** por unidad son opcionales y hoy son **solo
    texto** bajo cada unidad — ya no alimentan ninguna gráfica (la alimentaban
    hasta 0053). ⚠️ Se guardan **en porcentaje** (27.6 = 27,6 %), pero Excel
    entrega las celdas con formato de porcentaje como **fracción** — `parsePct`
    (`cloneShared.jsx`) normaliza ambas formas y un número ≤ 1 se asume fracción.
    `level` es texto del Excel, **no** se deriva del puntaje.
  - **Gráfica de ejes transversales (`clone_unit_plans.chart`, 0053).**
    Parametrizable por el tutor y **sin cálculo**: cada barra es `{label, value,
    color}` — texto libre, valor y color — capturada a mano en el modal (no viene
    del Excel). Sin barras, no se dibuja nada. Escala **0–100 literal** (barra
    llena = 100), elegida sobre "relativo al máximo" para poder comparar dos
    grupos o dos planes mirando la misma barra. El valor se muestra **sin `%`**:
    el tutor puede estar cargando un puntaje y no una proporción.
  - ⚠️ **`color` se guarda como SLOT 1..8, nunca como hex.** El hex real sale de
    `--viz-N` (`styles.css`), que tiene su propio paso para modo oscuro. Guardar
    el hex congelaría el color claro en modo oscuro y obligaría a reescribir los
    planes al recalibrar la paleta.
  - **"Ejes articuladores" = las barras de la gráfica (sep 2026).** A pedido del
    piloto, el tablero solo muestra esos ejes (tarjeta contadora + gráfica). Los
    `ejes` por unidad (0052) siguen en los datos y en el modal del tutor, pero
    **no se pintan** en el tablero: dos cosas distintas con el mismo nombre
    confundían. (El informe de efectividad sí sigue imprimiendo los ejes de la
    unidad.) Cada tarjeta aparece solo si hay de qué contar — nunca un **0**.
  - **El libro va en el propio módulo.** El tablero pinta al final (bajo
    "📕 Libro") el `content` del módulo `clone_dashboard`, editable desde el
    editor de ruta como cualquier lección — es el mismo para todos los grupos
    del curso, a diferencia del plan. Se muestra aunque no haya plan y no se
    imprime.
  - **Gráfica y orden de trabajo van lado a lado** (`twoCols`) cuando hay ambos y
    la pantalla es ancha; la gráfica queda `sticky` para cruzarla con la lista sin
    devolverse. En móvil se apilan: bajo ~380 px por columna los nombres de ejes
    y los títulos de unidad se parten.
  - ⚠️ **La paleta `--viz-1..8` está validada como CONJUNTO** (banda de
    luminosidad, croma, separación para daltonismo y contraste) contra las dos
    superficies de la app. La peor pareja adyacente queda en ΔE 9.1 (protanopía),
    legal **solo** porque cada barra lleva siempre su nombre y su valor en texto.
    Si se toca un color hay que revalidar el conjunto, y **no** convertir esos
    rótulos en leyenda ni en tooltip.
  - **Dónde se ve:** `CloneUnitDashboard.jsx` (page `clone-dashboard`, `nodeId` = id
    del módulo). Se agrega a la ruta desde el editor (botón "Agregar Plan de
    Unidades del libro"); el botón `📚 Cargar plan` de esa fila solo lleva a
    "Grupos y listados", porque el contenido no vive en el módulo.
  - ⚠️ **El nodo se completa al ABRIRLO**, haya plan o no — deliberadamente
    distinto del acta de cierre (§12). Si dependiera de que el tutor ya lo hubiera
    cargado, un tutor despistado dejaría trabados el nodo siguiente y el
    certificado; el docente ve un estado vacío ("tu tutor aún no publicó el plan")
    y sigue su ruta.
  - `clone-dashboard` **NO va en `CLONE_PAGES`**: a diferencia de asistencia y
    efectividad, este sí vive dentro de la ruta y debe pasar por los guards de curso.
- **Peso:** las cuatro páginas y `cloneShared.jsx` van lazy, así que una cuenta
  normal nunca descarga esos chunks.

### 14. Rondas de preguntas del banco (módulos 4 y 6)

Los módulos 4 (**primera ronda**) y 6 (**ronda final**) de las rutas de 7
módulos son rondas de preguntas que la Clase en Vivo muestra **una a una**
(tipo Kahoot). Backend: `0075_rondas_banco_preguntas.sql` (GENERADA por
`scripts/build-rondas.mjs`; correr manual en SQL Editor; probada con
`scripts/test-migraciones/run-rondas.mjs`).

- **Siguen siendo módulos.** Por dentro son un reto `quiz` (lo único que el modo
  en vivo recorre pregunta a pregunta), pero conservan id/título/orden/XP y el
  mapa, el editor y el panel en vivo los rotulan como **MÓDULO** / "Ronda de
  preguntas". La marca es `challenge_data.bank` (+ `bankRound` 1|2) y el helper
  `isQuestionRound`/`displayType` de `src/lib/questionBankMeta.js`.
  `passingScore: 0`: una ronda nunca frena la ruta.
- **Banco** (`src/lib/questionBank.json`, ~800 KB, chunk lazy fuera del
  precaché): 902 preguntas — Matemáticas 226, Lectura crítica 193, Sociales y
  Ciudadanas 227, Biología 115, Física 62 y Química 79. Desde dic 2026 las seis
  son bancos «media o alta» con la rejilla CEINFES (abajo); ver
  `scripts/banco-preguntas/README.md`. GENERADO desde los Word por `scripts/banco-preguntas/build.py` — ver su
  README. No editar a mano.
- **Matemáticas = banco con rejilla CEINFES (nov 2026).** El documento
  «Preguntas de dificultad media o alta — Matemáticas» (229 preguntas de los
  simulacros GO/AR/H, Saber PRO 2026 y Pensar) reemplaza a TODO el banco anterior
  (`mate-NN`: documento de 50 + cuadernillo + diagnóstica). El equipo académico
  pidió **omitir la 144, la 202 y la 209** y correr la numeración: quedan 226,
  ids **`mt-001`…`mt-226`** (la 145 del Word es `mt-144`). Lo arma
  `scripts/banco-preguntas/matematicas.py` cruzando cada pregunta con su fila de
  la **rejilla** `scripts/data/rejillas-ceinfes-2022.xlsx` (hoja Matemáticas).
  Dic 2026: llegó el Word «opciones en texto» — en 23 preguntas las opciones que
  eran imagen ahora son texto/fórmula; mismos ids. Las rondas quedan FIJAS en
  `RONDAS_CARGADAS` (las que cargó 0089): con el Word nuevo cambian tiempos y el
  algoritmo elegiría otras sin motivo.
  - **Dificultad real** del documento (Media/Difícil). Primera ronda = media,
    ronda final = difícil, ambas 4/4/2. Competencia = la de la rejilla; la
    evidencia de la guía dentro de esa competencia la elige `evidencia_guia`
    (criterio editorial, a revisar). Pista = la «Tarea» de la rejilla;
    explicación = componente · tema · qué evalúa. `topic` = "Componente — Tema".
  - Cada pregunta lleva `componente` (se copia al módulo con la evidencia, para
    los informes) y `nebulosaId`. El texto completo de la rejilla (eje, estándar,
    acción, afirmación, evidencia, tarea, complejidad) va a
    **`src/lib/rejillaMatematicas.json`** (deduplicado, por id `mt-NNN`): es la base
    para organizar el informe; **todavía no lo lee ninguna pantalla**.
  - Imagen con texto antes y después → `imagePosition: 'between'` +
    `questionAfter` (`bankToModuleQuestion` ya los copia). Varias figuras
    intercaladas → markup `![Figura N](/preguntas/…)` dentro del enunciado
    (`parseRich` acepta rutas del sitio desde nov 2026). 4 pares comparten un
    texto ("Usa el texto compartido… pregunta 75"): van como texto de apoyo
    `mtp-01..04`. Las imágenes de los bancos anteriores siguen en
    `public/preguntas/matematicas/` porque las rondas ya guardadas las usan.
  - `0089_rondas_matematicas_banco_rejilla.sql` cambia las preguntas de los
    módulos 4 y 6 — solo donde todas vienen de un banco anterior (`mat-`/`mate-`);
    con preguntas propias del tutor no toca nada. Probada con
    `scripts/test-migraciones/run-rondas-matematicas-0089.mjs`. `run-equilibrio.mjs`
    prueba 0084 con el banco anterior congelado (`banco-matematicas-oct2026.json`).
  - Historia: oct 2026 `mate-NN` reemplazó a `mat-NN` (0080). Nunca reutilizar
    un prefijo: el análisis de ítems agrupa por id. `isBankQuestionId`
    (`QuizCreatorModal`) lista los prefijos del banco: agregar ahí uno nuevo.
- **Ciencias = bancos con rejilla CEINFES (dic 2026).** Biología 115 (con las 25
  de «Ciencia, tecnología y sociedad»), Física 62 y Química 79 (`bi-`, `fi-`,
  `qu-NNN`) reemplazan a `bio-`/`fis-`/`qui-NN`. Mismo `media_alta.py`; la hoja
  «Ciencias Naturales» se cruza por ID Nebulosa. Evidencia por materia
  (`evidencia_ciencias`). ⚠️ En las 25 CTS el Word y la rejilla no coinciden en
  competencia/componente: se usa el Word (a revisar). Química, ronda final: Uso
  comprensivo tiene 1 difícil y se completa con 2 medias. Rondas en BD:
  `0093_bancos_ciencias_rejilla.sql` (además actualiza `mt-176` en su lugar).
  Probada con `scripts/test-migraciones/run-bancos-0093.mjs`.
- **Lectura y Sociales = bancos con rejilla CEINFES (dic 2026).** «Preguntas de
  dificultad media o alta — opciones en texto» (193 y 227) reemplazan a TODO el
  banco anterior (`lec-NN`, `soc-NN`: documentos base + ampliación). Ids
  **`lc-NNN`** y **`sc-NNN`** con el número del Word. Lo arma
  `scripts/banco-preguntas/media_alta.py`, con el mismo parser de
  `matematicas.py` y las hojas «Lectura Crítica» y «Sociales y Ciudadanas».
  - Competencia de la rejilla = la de la guía (una a una). Evidencia elegida por
    `evidencia_lectura`/`evidencia_sociales` (componente + texto; editorial, a
    revisar). Pista = «Tarea»; sin tarea (3 de Lectura, 22 de Sociales),
    `PISTA_GENERAL` por competencia. Rondas: media / difícil, 3/4/3.
  - Textos compartidos ("Usa el texto compartido… pregunta N") → texto de apoyo
    `lcp-`/`scp-NNN`, fuera de las rondas predeterminadas. En Lectura el texto de
    cada pregunta suelta va aparte (`lct-NNN`, si pasa de 250 caracteres); en
    Sociales solo los muy largos (`sct-NNN`, > 700). «Tomado de…» de una imagen
    va al final de la explicación.
  - Rejilla por pregunta en `src/lib/rejillaBancoLectura.json` y
    `rejillaBancoSociales.json` (⚠️ NO confundir con `rejillaSociales.json`, que
    es la de la tabla de efectividad, `tareasRecomendaciones.js`).
  - Los informes agrupan componentes por área (`componenteRows`: clave
    "área|componente", `fullLabel` con el área si hay varias).
  - `0092_bancos_opciones_en_texto.sql`: actualiza EN SU LUGAR las 23 preguntas
    de Matemáticas en toda ronda donde estén (solo enunciado/opciones; la pista
    del tutor se conserva) y reemplaza las rondas de Lectura y Sociales que
    siguen 100 % con el banco anterior. Probada con
    `scripts/test-migraciones/run-bancos-0092.mjs`.
  ⚠️ `build-rondas.mjs` ya **no reescribe** migraciones existentes (0075/0078
  están aplicadas): un cambio del banco después va en una migración nueva.
- ⚠️ **REGLA QUE NO SE PUEDE ROMPER (nov 2026): cada ronda cumple la distribución
  por competencias de la Guía Saber 11.° 2026-1** (`src/lib/saberGuide.js`:
  catálogo de competencias → afirmaciones → evidencias + `checkRound`). Porcentajes
  llevados a enteros por mayor residuo: en 10 preguntas, Matemáticas 4/4/2,
  Lectura 3/4/3, Sociales 3/4/3, Ciencias 3/3/4; mínimo 5 preguntas.
  - Cada pregunta guarda solo `evidencia` ('2.3'); de ahí salen afirmación y
    competencia. La asociación del banco la hacen `matematicas.py` y
    `media_alta.py` (`evidencia_*`) y es **criterio editorial, a revisar
    por el equipo académico**. Una pregunta propia del tutor debe elegir evidencia;
    a una del banco no se le puede cambiar (si no, reetiquetar "cuadraría" el reparto).
  - Mientras arma la ronda, el tutor ve una barra fija (`RoundBar`) con lo que falta o
    sobra por competencia, medido contra la ronda de 10 (`ROUND_TARGET`) o su tamaño
    si es mayor; los filtros del banco repiten esa cuenta.
  - Se exige en 4 puntos: guardar la ronda (`QuizCreatorModal`),
    publicar la ruta (`auditRounds`), iniciar la clase (`LiveHost`) y en el servidor
    (`0084`: `saber_round_problem` + trigger en `live_sessions`, que rechaza entrar a
    una ronda que no cumpla). El **borrador** sí puede guardarse sin cumplir.
  - Si cambian los porcentajes o evidencias: `saberGuide.js` y una migración nueva
    que reemplace `saber_round_problem` (la genera `build-rondas.mjs` desde el
    catálogo); probar con `scripts/test-migraciones/run-equilibrio.mjs`, que cruza el
    veredicto de SQL y frontend.
  - ⚠️ Es regla de RONDA (`challenge_data.bank`): un quiz normal, sin banco, no la lleva.
  - ⚠️ **La guía del Icfes solo se usa para poner reglas** (porcentajes y clasificación de preguntas). No generar a partir de ella contenido adicional: preguntas, materiales, resúmenes ni páginas para estudiantes.
- **El tutor elige del banco** en el editor de ruta: ✏️ en la ronda (o el chip
  "🎮 Primera ronda · N preguntas") → "📚 Elegir del banco" (`QuestionBankPicker`):
  filtros por dificultad, búsqueda, aviso si la pregunta ya está en la otra
  ronda, "↺ Volver a las predeterminadas". Agregar **copia** la pregunta al
  módulo; editarla allí no toca el banco.
  - **Contexto visible (nov 2026).** Las preguntas que comparten un contexto
    (lecturas, infografías, tablas) van agrupadas en el selector bajo un
    encabezado "📖 Contexto · N preguntas" con "Leer el contexto completo"
    (`PassageToggle`/`PassageView` en `route-editor/PassageView.jsx`: párrafos,
    tablas con `|`, imágenes ampliables y fuente), en todas las asignaturas, no
    solo Lectura. Las preguntas ya en el módulo (`QuizCreatorModal`, plegadas o
    en edición) traen el mismo botón y la imagen del enunciado. "Ver opciones"
    muestra además la explicación. Antes solo se veía el título del texto.
- ⚠️ **Dificultad provisional, asignada al azar** (semilla fija) mientras el
  equipo académico la define — salvo **Sociales**, cuyo documento trae la
  dificultad real (primera ronda = baja y media; ronda final = alta). Cinco preguntas se **corrigieron** respecto al Word
  (clave o datos que no cuadraban) — ver README del banco. Una pregunta con
  `review` queda fuera de las predeterminadas (hoy no hay ninguna).
- **Texto de lectura por pregunta** (`question.passage`): viaja copiado en cada
  pregunta porque se eligen sueltas. Lo pintan `QuizChallenge` (autodirigido),
  `LiveQuestionView` (`LivePassage`, caja con scroll) y el panel del profesor.
- **Pista del tutor** (`question.hint`): en vivo llega sola a un tercio del
  tiempo (`hintDelayMs`, mínimo 8 s, contado desde `question_started_at` del
  servidor): el tutor del curso la dice con `reactCharacter('idle', …)` y queda
  escrita en la tarjeta; el profesor la ve desde el inicio. Fuera de la clase, el
  estudiante la pide con "💡 Pedir una pista".
- `_snapshot_module_questions` (0075) ahora lleva también `passage`, `hint` y
  `questionAfter` a los estudiantes. La respuesta y la explicación siguen SOLO en
  `live_session_keys`.
- ⚠️ La migración solo convierte módulos que siguen "Pendiente" o con el banco
  viejo en texto (0064); lo editado a mano lo respeta y lo informa. Avisa
  también los cursos con **borrador sin publicar**: publicarlo devolvería los
  módulos 4 y 6 anteriores.

### 15. Bitácora: resultados Saber del colegio (módulo 3)

Sección de lección `{type:'saber-results', …}` (`src/components/SaberResults.jsx`)
que muestra cómo le va al colegio en la Prueba Saber de la asignatura: fila de
indicadores (puntaje vs. país, % en niveles 3–4, competencia a reforzar), barras
por **competencia** y por **componente** (colegio = barra, promedio nacional =
marca) y los 4 **niveles de desempeño** como barra 100 % apilada; "Ver como
tabla" y "¿Qué nos dicen los datos?". Backend: `0076_bitacora_resultados_saber.sql`
(GENERADA por `scripts/build-bitacora.mjs`; probada con
`scripts/test-migraciones/run-bitacora.mjs`), que AGREGA la sección al final del
módulo 3 de las seis rutas (incluye Ciencias Sociales) sin tocar lo demás.

- ⚠️ **Va SIEMPRE en el módulo de `"order"` 3, sin mirar el título** (`0079`).
  0077 la buscaba por título "Bitácora…" y en Ciencias Sociales el módulo 7
  también se llama así: la sección quedó en el 7. No volver a elegir el módulo
  por título.
- ⚠️ **Los datos son SINTÉTICOS** (`synthetic: true` → la tarjeta dice "Datos de
  ejemplo"). Con resultados reales del colegio, se cambian los números en el
  script (o en la sección del módulo) y se quita `synthetic`.
- Cursos de Biología/Física/Química: `focus` resalta su componente; los demás van
  en el tono tenue de la misma rampa.
- **Colores:** la barra es `--viz-1`; los niveles usan la rampa ordinal
  `--lvl-1..4` (+ `--lvl-ink-*` para las cifras), validada con el validador de la
  guía dataviz. ⚠️ Los temas de curso son fondos oscuros aunque la app esté en
  claro: por eso `[data-course-theme]` usa la variante oscura de la rampa.

### 16. Editor de ruta: un tutor, varios colegios (oct 2026)

Un tutor puede dar el mismo curso en varios colegios, y cada colegio tiene su
propia versión del curso (fork: `courses.parent_course_id` + `institution_id`).
`InstructorRouteEditor.jsx` pinta sobre el editor la barra **🏫 Colegio**
(`SchoolSwitcher`): una pastilla por colegio del tutor.

- **Colegio con versión** → la abre. **Sin versión** ("＋ crear versión") → modal
  que la crea con `forkCourseForInstitution` copiando la ruta que se elija: la que
  se está editando (por defecto), la ruta base o la de otro colegio. Se copia lo
  **publicado**; un borrador no viaja.
- **Curso no habilitado en el colegio** (`institution_courses`) → pastilla en
  gris. Habilitarlo lo hace un admin y **se lo concede a todos los estudiantes
  del colegio** (`sync_my_institution_courses`, 0028) — por eso el editor no lo
  ofrece.
- Cambios sin guardar: `CourseEditor` reporta `onDirtyChange` (foto JSON de
  módulos + nombre + certificado tras cargar/guardar/publicar/descartar) y se pide
  confirmación al cambiar de colegio o "Volver".
- ⚠️ **Los colegios salen de `instructor_institutions`.** Sin filas allí se cae al
  `institution_id` del perfil y la barra muestra **uno solo** — es la primera
  causa de "solo me aparece un colegio". Se asignan en Admin → Colegios.
  `scripts/demo_tutor_dos_colegios.sql` arma un colegio de prueba sin
  estudiantes para demostrarlo.
- **Versiones de ruta (page `route-versions`, `RouteVersions.jsx`, migración
  `0082`).** Biblioteca por curso, para tutores y admin: la ruta base, la
  versión de cada colegio y las **plantillas**. Cada tarjeta muestra módulos,
  última modificación, actividades de apertura/pausa y una **nota**
  (`courses.version_note`: "jornada única", "grupos grandes"…). Acciones:
  👁 vista previa (`RoutePreviewModal` con lo publicado), 📝 nota, 📋 usar en
  otro colegio y ⭐ guardar como plantilla. Solo dentro del mismo curso.
  Filtro **"Solo las mías"** (por defecto para el tutor): sus plantillas y las
  versiones de sus colegios; la ruta base siempre se ve. El admin ve todas.
  Solo cursos de las asignaturas: los de tema `detective`, `escape-room`,
  `lab` (3 laboratorios) y `time-travel` (`ROUTE_VERSION_THEMES`, por tema y no
  por nombre).
  - **Plantilla** = fila de `courses` con `is_template = true`,
    `parent_course_id` = curso base e `institution_id` NULL (constraint
    `courses_template_shape`). Como la resolución del estudiante busca la
    versión **por colegio**, ninguna plantilla llega nunca a un estudiante. El
    tutor maneja las suyas (RLS de 0082); leer las de otros ya lo permitía 0041.
    Se excluyen del análisis de ítems y aparecen como "⭐ Plantilla «…»" en los
    "Copiar desde" / "📥 Importar" del editor.
  - **Usar en otro colegio:** si el colegio no tiene versión, se crea con
    `forkCourseForInstitution` desde esa ruta. Si ya tiene, **no se pisa**: se
    abre su editor con la ruta cargada como cambio sin guardar
    (`XS.routeEditorIntent` → `CourseEditor importFrom`), igual que "📥 Importar",
    y el tutor revisa y publica. El admin no tiene editor de ruta: solo crea
    versiones nuevas.

---

### 17. Ajustes del testeo de la Clase en Vivo (nov 2026)

Salieron del testeo con docentes. Backend: `0088_calendario_historial_comentarios.sql` (probada con `scripts/test-migraciones/run-historial-comentarios.mjs`).

- **Salidas de la pestaña** (`openFocusReporter`/`subscribeFocus` en `liveClient.js`, `AwayIndicator` en `LivePresentation.jsx`): con una pregunta abierta y sin responder, si el estudiante deja la pestaña o la app (`visibilitychange`), el profesor ve "👀 N salieron de la pestaña · M fuera ahora" (clic = nombres, veces y segundos) en la presentación y el panel, y una columna "Salió de la pestaña" en el informe de cierre. Al volver, el estudiante ve un aviso. Va por **broadcast de Realtime**: sin tabla ni migración y **no se guarda** — solo lo ve el profesor con el panel abierto; si recarga, se pierde el conteo. No se vigila después de enviar la respuesta. ⚠️ Requiere que Realtime permita canales públicos (opción por defecto del proyecto); si se pasa a "solo canales privados", esto deja de llegar sin errores visibles.
- **Confirmar la respuesta** (`LiveQuestionView`): tocar una opción solo la marca; se envía con "✓ Sí, enviar" ("¿Estás seguro de que tu respuesta es la B?", barra pegada abajo). Al cerrar el tutor, varios marcaban opciones sin querer.
- **Reloj del estudiante** (`Countdown big`): min:seg grande y pegado arriba de la tarjeta. **Campana** (`sBell`) al quedar 10 s, solo si el reloj *pasa* por ahí (quien entra con menos tiempo no la oye). Suena también en la presentación y en el panel del profesor.
- **Aviso de ritmo** (`PaceNotice`): al abrir la primera pregunta de cada módulo, "El avance depende del docente, tómate el tiempo de cada pregunta (2 min)". También va en el lobby.
- **Opciones barajadas** (`lib/liveShuffle.js`): en el banco la correcta cae casi siempre en la B (Lectura 91/160). Se baraja solo el ORDEN EN PANTALLA con una semilla `sesión|módulo|pregunta`, así profesor y estudiantes ven las mismas letras; el estudiante envía el índice **original** y el servidor califica igual (sin SQL). No se baraja si una opción depende del orden ("todas las anteriores", "A y B").
  - ⚠️ Toda vista nueva de una pregunta en vivo debe usar `optionOrder(liveSeed(session, idx), options)` o sus letras no coincidirán con la proyección. El repaso (`MyLiveClasses`) usa el orden original y marca el texto, no la letra.
- **Competencia · tema · dificultad** (`components/LiveQuestionMeta.jsx`, lazy para el estudiante): competencia desde `evidencia` + `bank` del módulo (`bankArea`, lo pasa `GuidedClassView`); **tema** desde `src/lib/questionTopics.json`, GENERADO por `node scripts/build-temas.mjs` (limpia el `topic` del banco, que mezcla nivel y competencia; ~200 de 544 preguntas tienen tema). La página del PIN no lo muestra (no tiene la ruta).
- **Tip del profesor** al revelar (`StrategyTip`, textos en `src/lib/strategyTips.js`: uno por competencia + uno general). ⚠️ **Borrador para revisión del equipo académico**: estrategias generales escritas para Experia, no tomadas de la guía del Icfes. En la presentación se oculta/muestra con **T**.
- **Imágenes y tablas ampliables** (`ZoomImg`/`ZoomBox` en `ui.jsx`): antes eran enlaces `target="_blank"` y en el celular el estudiante "se salía" de la clase. Ahora se abren en una capa (zIndex 6000) con lupa; dentro de un botón de opción, ampliar no cuenta como responder. Toda imagen `![](url)` de `RichText` y toda tabla de `QuestionText` las usan.
  - ⚠️ **Gráficas borrosas = imágenes pequeñas**: 58 de las 107 imágenes de `public/preguntas/` miden menos de 700 px (algunas ~200 px, recortadas de los Word). `ZoomImg` ya no las estira más de 1,6× cuando el estilo pide `width:'100%'`, pero la solución real es volver a exportarlas en mejor resolución.
- **Sonidos** (`lib/sound.js`, todo sintetizado): acierto con fanfarria corta, error suave, "pop" al enviar, **redoble** (`sSuspense`, ~2,6 s) antes del podio y del ranking de una ronda terminada, y fanfarria. La pantalla "🥁 Y los resultados son…" sale en el estudiante, el panel y la presentación.
- **Avatar que reacciona** (`AvatarReaction`): acierto → salta con destellos (`wow`→`proud`); error → se sacude (`sad`→`oops`). Respeta `prefers-reduced-motion` (`.xp-react`).
- **Ranking completo** (`FullRanking`): top 5 + "Ver ranking completo (N)". La presentación ya no corta en 10.
- **Resultados que no cargaban** (`LiveResults`): reintenta solo (1,5 / 3 / 6 s); si sigue fallando, muestra el conteo que el propio dispositivo anotó en cada revelado (`sessionStorage` `experia:live-local:<sesión>`). Ya no dice "No pudimos cargar".
- **Avatar antes de la clase** (`app.jsx` + `GuidedSessionBanner`): el candado de ruta ya **no** tapa el perfil (`onProfile`), y si el estudiante de un curso con tema no tiene avatar, el aviso le ofrece crearlo primero ("Unirme sin avatar por ahora" queda como opción). En el celular, `AvatarStudio` muestra las opciones por pestañas (antes eran ~40 caras casi iguales seguidas).
- **Solo banco en las rondas** (`QuizCreatorModal`): con `bank`, el **profesor** no ve "Agregar pregunta" ni "Duplicar"; el admin sí. Cada pregunta de la ronda muestra su competencia.
- **"Mis clases en vivo"** (page `live-history`, `MyLiveClasses.jsx`, menú del estudiante): RPC `live_my_history()` (por `auth.uid()`, solo sesiones `ended`, sin encuestas, incluye las que no alcanzó a responder) con la pregunta completa desde `course_modules`. **Vigencia según el calendario del colegio** (`institutions.calendar`, `live_review_until`): B → 31 de marzo y A → 30 de junio siguientes a la clase; sin calendario = sin límite. El calendario es obligatorio al crear un colegio y se cambia en Admin → Colegios → Ajustes. Solo tienen historial quienes entraron con su cuenta (clase guiada); los del PIN son anónimos.
- **"Ayúdanos a mejorar"** (`FeedbackButton.jsx`, cabecera del instructor, lazy): tabla `platform_feedback`. El autor lo completa un trigger desde el perfil; insertan instructor/admin y solo el admin lee. Se revisan en **Admin → Comentarios** (`AdminFeedback.jsx`, page `admin-feedback`), con estado nuevo/revisado/resuelto y exportación a Excel.

### 18. Informes de la Clase en Vivo, ranking semanal y familia (nov 2026)

Backend: `0090_informes_clase_en_vivo.sql` + Edge Function `send-parent-reports`.
Lógica pura y TEXTOS en `src/lib/liveReport.js`; bloques visuales en
`src/components/ReportBlocks.jsx` (colores literales: se imprimen y van al correo).

- **Datos:** `live_answers` guarda también `question_id` y `componente` (copiados al
  responder, como la evidencia de 0086; 0090 rellenó los anteriores desde el módulo).
  La competencia sigue saliendo de `evidencia` + `bank` con `saberGuide.js`.
  "Acierto del curso" = aciertos / respuestas, en todos los informes (la misma vara).
  **Niveles de desempeño** (`nivel`, `NIVELES`; documento "Niveles de Desempeño" CEINFES, dic 2026):
  Alto-Bajo 0–40 % · Alto-Medio 41–70 % · Alto-Alto 71–100 %, cada uno con su descriptor.
  Con menos de 6 ítems → "En calibración" (`nivel(pct, n)`; sin `n` no aplica, p. ej. promedio del curso).
  Se muestran con descriptor en los cuatro informes (`NivelesGuia`, `NivelDestacado` en ReportBlocks)
  y en el correo; docente y colegio ven cuántos estudiantes hay en cada nivel y el nivel de cada uno.
  ⚠️ Cortes y mínimo de 6 ítems: propuesta a validar con el equipo pedagógico. Pendiente del
  documento (no implementado): comparación con el simulacro del lunes e insignia del checkpoint.
- **Docente** (`ClosingReport` en `LiveHost.jsx`, se abre solo al terminar): indicadores,
  aciertos por competencia y componente, recomendaciones generales y tabla por
  estudiante (aciertos, nivel, salidas). Botón **📧 Enviar informe a padres**: arma un
  correo por estudiante (`src/lib/parentEmail.js`) y la función lo envía al acudiente.
  ⚠️ El cliente nunca elige destinatarios: la función valida que quien envía sea el
  host (o admin), que la clase haya terminado, y toma el correo de `student_guardians`.
- **Estudiante** (`LiveResults`): sus resultados vs. el promedio del curso (marca en
  cada barra), por componente, y "Qué practicar".
- **Familia** (`FamilyReport.jsx`, menú del estudiante "Informe para mi familia"): todas
  sus clases (`live_my_history`), fortalezas, consejos de ACOMPAÑAMIENTO EMOCIONAL antes de
  la prueba y mención de honor si quedó en el top 3 la semana pasada. Imprimible.
  ⚠️ A la familia no se le dan consejos de contenido (pedido del equipo, nov 2026):
  `consejosFamilia` elige un mensaje según el nivel general (confianza / celebrar avances /
  apoyo) y, si un área le cuesta, cómo acompañarlo en ella; `TIPS_GENERALES_FAMILIA` =
  bienestar, nervios, descanso, no comparar. `RECOMENDACIONES` ya no tiene textos `familia`.
- **Colegio** (`SchoolReport.jsx`, docente y admin, "Informe del colegio"): RPC
  `school_live_report` (rango de fechas): por materia, competencia, componente, mejores
  estudiantes, mención de honor y clases incluidas; imprimible. Abajo, **correos de
  acudientes**: plantilla Excel con los estudiantes, carga masiva (columnas "Correo
  estudiante", "Correo acudiente", "Nombre acudiente") y corrección a mano.
  `student_guardians` es tabla aparte (no columna de profiles) para que el estudiante no
  pueda cambiar el correo de su acudiente.
- **Ranking** (`SchoolRanking.jsx`, todos los roles): RPC `school_weekly_ranking` suma los
  puntos (`live_participants.score`) de TODAS las materias por estudiante, semana lunes–
  domingo hora de Colombia. Mención de honor = top 3 de la semana anterior.
- **Solo cuentan los participantes con cuenta** (clase guiada): los del PIN son anónimos y
  no tienen colegio. El colegio es `profiles.institution_id`. Permisos:
  `can_see_institution` (admin, quien es del colegio o el docente asignado). ⚠️ La RLS de
  `profiles` solo deja al docente leer estudiantes de SU colegio (`my_institution`): un
  docente asignado a otro colegio por `instructor_institutions` ve el informe y el ranking
  (RPC) pero no la lista de acudientes de ese colegio.
- ⚠️ Los textos de recomendaciones y tips son una propuesta editorial **a revisar por el
  equipo académico** (no salen de la guía del Icfes, §14).
- **Salida de la clase** (Presence, `useClassPresence`/`watchClassPresence` en
  `liveClient.js`): el estudiante está "en la clase" mientras tenga la vista abierta (guiada
  o PIN). Si cierra la pestaña, se va a otra parte o pierde conexión, el profesor ve una
  alerta (🚪, confirmada a los 5 s para no alertar por un corte breve) y, si cambia de
  pestaña, otra (👀) — en cualquier fase, no solo con una pregunta abierta. El estudiante ve
  un aviso al volver y el navegador pide confirmación al cerrar. Las salidas van a la
  columna "Salió de la clase" del informe. Sin tabla: si el profesor recarga el panel, se
  pierde el conteo.
- **Imágenes que "sacaban de la plataforma" (nov 2026):** abrir una imagen en pestaña nueva es una navegación y el service worker respondía con la app (index.html). `navigateFallbackDenylist` (vite.config.js) excluye ahora toda ruta con extensión de archivo. No quitar esa regla.

## File Structure

```
src/
├── main.jsx                 # Bootstrap, session restore
├── app.jsx                  # Shell: sidebar, header, routing
├── styles.css               # Design system
├── store/store.jsx          # Reactive store + modules
├── lib/
│   ├── saberGuide.js        # Guía Saber 11: competencias, afirmaciones, evidencias + regla de distribución de las rondas (PURO)
│   ├── effectiveness.js     # Motor PURO de la Tabla de Efectividad (P.E.P., VALOR, efectividad de sesión)
│   ├── tareasRecomendaciones.js # PURO: reparte las preguntas en recomendaciones (bajo el umbral) y tareas (sobre él)
│   ├── rejillaTareas.json   # Rejilla académica GENERADA (scripts/build-rejilla.mjs) — no editar a mano
│   ├── avatarKit.jsx        # Avatar del estudiante: catálogos DiceBear + <Avatar/> (retrato) + RANKS
│   ├── avatarBody.jsx       # Cuerpo entero + armadura por rango (arte propio)
│   ├── supabaseClient.js    # Supabase init
│   ├── loadStudentSession.js # Load XP, badges
│   ├── idleTimeout.js       # Idle auto-logout (30 min)
│   ├── theme.js             # Dark/light + accents
│   ├── liveClient.js        # Modo Aula en Vivo: RPCs + suscripciones realtime
│   ├── liveShuffle.js       # Orden barajado (con semilla) de las opciones en la clase en vivo (PURO)
│   ├── strategyTips.js      # Tips de estrategia por competencia para el profesor (BORRADOR académico)
│   ├── questionTopics.json  # Tema por pregunta, GENERADO por scripts/build-temas.mjs
│   ├── feedback.js          # Ayúdanos a mejorar: enviar/leer comentarios de profesores
│   └── sound.js             # Beeps Web Audio (sin archivos) + mute para el modo en vivo
├── components/
│   ├── ui.jsx               # Reusable components
│   ├── Sidebar.jsx
│   ├── Header.jsx
│   ├── Onboarding.jsx
│   ├── AvatarChip.jsx       # Avatar + rango en la cabecera (lazy, solo con tema activo)
│   ├── RoomLobby.jsx        # Sala de entrada: el estudiante con varios cursos elige al ingresar (lazy)
│   ├── CourseSwitcher.jsx   # "Estás en …" en la cabecera, para cambiar de sala (lazy)
│   ├── CourseAmbient.jsx    # Gate: lazy-loads the active course's theme overlay
│   ├── DetectiveAmbient.jsx, EscapeRoomAmbient.jsx, LabAmbient.jsx, TimeTravelAmbient.jsx
│   ├── ThemeCelebration.jsx, CharacterBubble.jsx  # Themed celebration + companion
│   ├── LivePresentation.jsx # Modo Aula en Vivo — presentación del profesor (diapositivas + ◀/▶ + teclado)
│   ├── LiveQuestionMeta.jsx # Competencia · tema · dificultad + tip del profesor (lazy para el estudiante)
│   ├── FeedbackButton.jsx   # Ayúdanos a mejorar, en la cabecera del instructor (lazy)
│   └── ErrorBoundary.jsx
└── pages/
    ├── landing.jsx, login.jsx
    ├── map.jsx, lesson.jsx, challenges.jsx
    ├── Grid.jsx, profile.jsx
    ├── InstructorItemAnalysis.jsx # Análisis de ítems: dificultad, discriminación, distractores
    ├── RouteVersions.jsx       # Versiones de ruta: base, colegios y plantillas — nota, vista previa, usar en otro colegio
    ├── ClosingRecord.jsx       # Acta de cierre: asistencia + observaciones → PDF (solo tutor/admin)
    ├── CloneAttendance.jsx     # PILOTO clon: el docente marca asistencia de SUS alumnos → acta
    ├── CloneEffectiveness.jsx  # PILOTO clon: tabla de efectividad (formulario + Excel) → informe
    ├── CloneGroups.jsx         # PILOTO clon (tutor): grupos por docente + listado de alumnos + plan de unidades
    ├── CloneUnitDashboard.jsx  # PILOTO clon: tablero de solo lectura con el orden de unidades del libro + ejes
    ├── LivePlay.jsx            # Clase en Vivo — enlace o QR #/live/<código>: guarda el código y lleva a iniciar sesión (0091)
    ├── LiveHost.jsx            # Modo Aula en Vivo — profesor (page 'live-host': lanzador + panel)
    ├── MyLiveClasses.jsx       # Mis clases en vivo: repaso del estudiante (page 'live-history')
    ├── AdminFeedback.jsx       # Admin → Comentarios de profesores (page 'admin-feedback')
    ├── AvatarStudio.jsx        # Pestaña "Mi avatar" del perfil (solo con curso temático)
    ├── AdminUsers.jsx, AdminCourses.jsx, etc.
    └── InstructorStudentView.jsx, forum.jsx, etc.

supabase/
├── migrations/          # Database schema (run manually in Supabase SQL Editor)
│   ├── 0001_init.sql
│   ├── 0007_multi_course.sql
│   ├── 0011_course_modules_area.sql   # adds area_id + allows type 'final_delivery'
│   ├── 0012_course_theme.sql          # adds courses.theme + character_line
│   ├── 0013–0016_seed_*.sql           # themed course seeds (detective/escape/lab/time-travel)
│   ├── 0017_active_users_institutions.sql  # is_active gate
│   ├── 0018_user_course_access.sql    # user_courses (strict per-user access)
│   ├── 0019_admin_manage_course_progress.sql
│   ├── 0020_seed_ecosistema_ia_course.sql  # 8-module video MOOC, sequential unlock
│   ├── 0021_seed_lectura_critica_llanto.sql # seed quiz con passage (texto+imágenes) — reemplazar URLs PLACEHOLDER
│   ├── 0022_live_classroom.sql             # Modo Aula en Vivo: tablas live_* + RLS + RPCs (scoring server-side)
│   ├── 0039_presence_gate.sql              # Código presencial: presence_gates/presence_unlocks + RPCs
│   ├── 0040_gate_module_content_server_side.sql # RPC get_course_modules_for_student: oculta content/challenge_data en el servidor
│   ├── 0041_cross_institution_fork_clone.sql # RLS: instructor multi-colegio puede leer forks de sus otros colegios para clonarlos
│   ├── 0042_presence_code_no_expiry.sql # Código presencial sin vencimiento (expires_at NULL)
│   ├── 0043_certificate_hours.sql # Intensidad horaria del certificado (courses.certificate_hours + certificates.hours)
│   ├── 0044_module_availability_window.sql # Ventana de disponibilidad de la entrega (course_modules.available_from/until + RPC)
│   ├── 0045_quiz_attempts.sql # Intentos + puntaje mínimo en quiz (quiz_attempts + RPCs record/reset)
│   ├── 0046_avatar_config.sql # Avatar del estudiante (profiles.avatar_config, jsonb)
│   ├── 0047_live_session_cleanup.sql # Clases en vivo colgadas: cierra las viejas + create_live_session cierra la anterior del curso
│   ├── 0048_analytics_capture.sql # Analítica: todos los intentos + respuestas por ítem (quiz_attempt_answers)
│   ├── 0049_analytics_rpcs.sql # Analítica: item_analysis + agregación por curso/módulo (server-side)
│   ├── 0050_closing_record.sql # Acta de cierre: tipo de módulo closing_record + course_roster + closing_records
│   ├── 0051_clone_role.sql # PILOTO TEMPORAL modo clon: profiles.ui_variant + clone_groups/_students/_attendance/_effectiveness
│   ├── 0052_clone_unit_plan.sql # PILOTO clon: tipo de módulo clone_dashboard + clone_unit_plans (orden de unidades + ejes por grupo)
│   ├── 0053_clone_plan_chart.sql # PILOTO clon: clone_unit_plans.chart (gráfica de ejes transversales parametrizable)
│   └── 0054_clone_effectiveness_unit.sql # PILOTO clon: clone_effectiveness.unit_label (unidad del libro trabajada)
└── functions/           # Edge Functions
    ├── bulk-create-users/
    └── send-reminders/
```

---

## Student Learning Path

```
1. Landing / Login
2. Onboarding (optional)
3. Area Selection (or Course Selection); con varios cursos, Sala de entrada en cada sesión
4. Learning Map - Interactive node graph
   ├── Module 1: Intro to DCE (shared)
   ├── Challenge 1: Drag-drop phases
   ├── Module 2: Empathy (shared)
   ├── Challenge 2: Empathy map
   ├── Module 3: Area-specific lesson
   ├── Challenge 3: Simulation
   ├── Module 4: Area-specific evaluation
   ├── Challenge 4: Matching concepts
   └── Final: Design Lab (5-question rubric)
5. Grid - Upload 2 Word documents
6. Instructor review & grading
7. Approved - Certificate + master badge
```

**Duration:** 20-30 hours per area  
**XP:** 100-300 per module; 9 levels (0 → 3500+)

---

## Customization

### Add New Learning Area

1. Edit `src/store/store.jsx`
2. Add to `AREAS`: `{ id: 'newarea', name: '...', icon: '...', color: '#...' }`
3. Add to `AREA_CONTENT[newarea]`: `m3: {...}, m4: {...}, simContext: '...', matchPairs: [...]`
4. Modules auto-generate; commit + push

### Change Lesson Content

1. Open `src/store/store.jsx`
2. Find module in `SHARED_MODULES` or `AREA_CONTENT[area].m3`
3. Edit `content: [...]` array
4. Commit + push

### Add Challenge Type

1. Define in `store.jsx` (e.g., `ctype: 'quiz'`)
2. Render in `src/pages/challenges.jsx`
3. Call `recordAttempt()`
4. Commit + push

---

## Environment & Deployment

**Frontend (`.env`):**
```
VITE_SUPABASE_URL=https://xyz.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
```

**Deployment:**
1. `git push` to main
2. Cloudflare Pages auto-builds (`npm run build`)
3. Publishes to CDN (~2 minutes)

**Local:** `npm run dev` (http://localhost:5173)

---

## Performance

- **Code splitting:** Pages lazy-loaded per role
- **Chunk vendors:** React, Supabase, XLSX in separate chunks
- **Memoization:** React.memo on large components
- **Narrow selectors:** useStore picks only needed state
- **CSS variables:** No runtime recalculation
- **Debounced resize:** Mobile detection (80ms debounce)

---

## Testing

**No test framework.** Manual testing:
- Dev: `npm run dev` + DevTools
- Dark mode: Click moon icon in header
- Supabase: Check SQL Editor + API usage
- Network: Verify RLS (403 = permission denied)
- Load: `node scripts/stress-test.js 50`

---

## Known Issues

1. **Hash routing:** URLs use `#/page/nodeId` (not pathname)
2. **RLS policies:** Check Supabase if students can't read data
3. **Realtime:** `route_configs` + `live_sessions`/`live_participants` (Modo Aula en Vivo) subscribed; other tables need refresh
4. **XP migrations:** Still migrating to course_progress table
5. **Content changes:** Require `git push` (no hot reload)
6. **Migraciones sin aplicar:** `0058` (bucket `corpus-normativo`), `0059` (regla de conteos en `clone_effectiveness`), `0061` (`live_sessions.closing_notes`, informe de cierre de la clase en vivo, §8), `0068` (`clone_unit_plans.book_url`, PDF del libro por grupo), `0063` (RPC `has_completed_live_session`; la columna `courses.requires_live_to_start` sí existe en producción y desde `0094` es el interruptor del candado por curso, §8) están escritas, pero **no se han corrido en el SQL Editor**. Ya aplicadas (oct 2026): `0062`/`0064` (Matemáticas), `0065`/`0066`/`0067` (Lenguaje, Sociales, Ciencias: apertura, estructura Saber y pausa activa — los módulos 4 y 6 siguen "Pendiente" hasta que el equipo académico suba sus preguntas), `0070` (retiró de Matemáticas las 2 "Pregunta en Vivo" de 0062) y `0069` (banco de actividades, §8). También `0071` (oculta al estudiante "Qué es este bloque"/"Cómo ejecutarlo"). Aplicada `0072` (diapositivas de la estructura Saber en el módulo 2). Aplicada `0073` (separa Ciencias Naturales en tres cursos: el actual pasa a "Ciencias Naturales — Biología" conservando id/progreso; "— Física" y "— Química" se crean como copia del curso base y de cada copia por colegio, con módulos/requirements remapeados y los mismos accesos —institution_courses, user_courses, course_enrollments— más course_progress vacío). Tras 0073, las migraciones que apuntan al fork `4d2af3cd…` siguen tocando solo Biología. Aplicada `0074`: devolvió el nombre original → "Laboratorio de Ciencias Naturales — Biología/Física/Química" (y sus copias por colegio); solo nombres.
   - Aplicada `0075` (rondas de preguntas del banco en los módulos 4 y 6, §14).
   - Aplicada `0076` (resultados Saber del colegio en el módulo 3, datos sintéticos, §15) y su refuerzo `0077` (familia completa de cada curso + diagnóstico por colegio).
   - Aplicada `0078` (rondas de Ciencias Sociales en los módulos 4 y 6, §14).
   - Aplicada `0079` (la sección de resultados Saber va siempre en el módulo 3; 0077 la dejó en el 7 de Sociales, §15).
   - Aplicada `0083` (Clase en Vivo: el puntaje usa el tiempo por pregunta que fijó el profesor, §8). Probada con `scripts/test-migraciones/run-live-tiempo.mjs`.
   - Aplicada `0084` (distribución por competencias de la Guía Saber 11, §14). Probada con `scripts/test-migraciones/run-equilibrio.mjs`.
   - Aplicada `0085` (`profiles.last_course_id`, recuerda la última sala del estudiante).
   - Aplicada `0086` (Clase en Vivo: respuestas por módulo y resultados por competencia, §8). Probada con `scripts/test-migraciones/run-live-resultados.mjs`.
   - Aplicada `0087` (Clase en Vivo: resultados al terminar una ronda, §8). Probada con `scripts/test-migraciones/run-live-resultados.mjs`.
   - Aplicada `0088` (calendario del colegio, historial «Mis clases en vivo», comentarios de profesores, §17). Probada con `scripts/test-migraciones/run-historial-comentarios.mjs`.
   - Aplicada `0089` (nov 2026: Matemáticas pasa al banco de 226 preguntas con rejilla; cambia las rondas de los módulos 4 y 6, §14). Probada con `scripts/test-migraciones/run-rondas-matematicas-0089.mjs`.
   - Aplicada `0090` (informes de la Clase en Vivo, ranking semanal y acudientes, §18). Falta **publicar la Edge Function `send-parent-reports`** (`supabase functions deploy send-parent-reports`; usa el mismo secret `RESEND_API_KEY`). Probada con `scripts/test-migraciones/run-informes.mjs` y `run-informe-logica.mjs`.
   - Aplicada `0092` (dic 2026: bancos «opciones en texto» — Matemáticas actualiza 23 preguntas en su lugar; Lectura y Sociales pasan a los bancos `lc-`/`sc-` con rejilla, §14). Probada con `scripts/test-migraciones/run-bancos-0092.mjs`.
   - ⚠️ **Sin aplicar `0093`** (dic 2026: Ciencias pasa a los bancos `bi-`/`fi-`/`qu-` con rejilla; `mt-176` en su lugar, §14). Probada con `scripts/test-migraciones/run-bancos-0093.mjs`.
   - Aplicada `0091` (dic 2026: entrar a la Clase en Vivo con cuenta y código + candado de todos los cursos hasta la primera clase, §8). Probada con `scripts/test-migraciones/run-live-codigo.mjs`.
   - Aplicada `0094` (dic 2026: el candado de la primera clase en vivo vuelve a ser por curso — `requires_live_to_start` del curso base + RPC `live_gate_open`; quedaron marcados los cursos base con tema y desmarcados DCE, GENIA y MOOC, §8).
   - **Pendiente** `0095` (dic 2026: quita la portada del libro en «El rastro de tu sangre en la nieve» —lc-001 a lc-003— de las rondas guardadas y de las clases abiertas). Probada con `scripts/test-migraciones/run-portada-0095.mjs`.
   - Aplicada `0082` (biblioteca de versiones de ruta: `courses.version_note`, `courses.is_template` + RLS de plantillas, §16). Probada con `scripts/test-migraciones/run-versiones-ruta.mjs`.
   - Aplicada `0081` (llena los módulos que aún dicen "Pendiente" —apertura 1, estructura Saber 2, pausa activa 5— copiando, dentro de cada familia de curso y por título, el módulo ya lleno de otra copia). Causa: 0064–0067 y 0069 solo llenaron UNA copia por colegio de cada asignatura; la **ruta base** (la que ve un colegio sin versión propia, p. ej. CEINFES) quedó con "Pendiente". Probada con `scripts/test-migraciones/run-pendientes-base.mjs`.
   - Aplicada `0080` (oct 2026: Matemáticas, las rondas de los módulos 4 y 6 pasan al banco nuevo de 50 preguntas, §14; además el snapshot en vivo lleva `optionImages`, §5). Probada con `scripts/test-migraciones/run-rondas-matematicas.mjs`.
   - ⚠️ **Rutas de las 4 asignaturas = SOLO sus 7 módulos** (oct 2026): 1 apertura (rompehielos/físicas) · 2 estructura Saber · 3 bitácora · 4 primera ronda · 5 pausa activa (solo físicas) · 6 ronda final · 7 cierre. No agregar retos "Pregunta en Vivo" por migración: las preguntas de la clase en vivo las sube el equipo académico desde el editor de ruta.
7. **CLI de Supabase inoperante:** sin `supabase/config.toml`, `db diff --linked` y `db push` fallan. Las migraciones se corren a mano; probarlas antes con `scripts/test-migraciones/`

---

## Resources

- **README.md** — Setup, content editing, load testing
- **Experia-Technical-Reference.md** — DB schema, API
- **Experia-Runbook-Despliegue-v12.md** — Deployment
- **Experia-Agente-Planes-Estudio.md** — ⏸️ Agente IA de planes de estudio: EN PAUSA. Estado, pendientes y punto de retome
- **Experia-Especificaciones-Visuales.md** — Design system: tokens, temas, componentes, accesibilidad
- **Supabase:** https://supabase.com/docs
- **React:** https://react.dev
- **Vite:** https://vitejs.dev

---

## Maintenance

- **Author:** Sergio Bahamon (sergiobaha05@gmail.com)
- **Version:** v15 (stable, multi-course)
- **Roadmap:** ⏸️ retomar el agente de planes de estudio (ver `Experia-Agente-Planes-Estudio.md`), migrar `InstructorStats`/`AdminAnalytics` a las RPC de 0049, informe posterior de clases en vivo (Fase 5 de `Experia-Plan-Analitica.md`), retención de datos, Sentry

