// ===== EDIT THESE =====
const SUPABASE_URL = "https://tnwqwcdclxlvpkmekccn.supabase.co";
const SUPABASE_KEY = "sb_publishable_kRZyLqRMCgek40GhmJWjbQ_aCjUuEgY"; // never the secret/service_role key
const COACH_EMAIL = "kiel.reid41@gmail.com";             // the hidden login behind the password
const COACHES = {                                    // name: colour
  "Renwick": "#1565c0",
  "Alexander": "#2e7d32",
  "Costa": "#c62828",
  "Mills": "#6a1b9a"
};
// ======================

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
// Same order as the three .video-library blocks on your page
const CATEGORIES = [["everyone", "Everyone"], ["defense", "Defense"], ["forwards", "Forwards"]];
const libraries = document.querySelectorAll(".video-library");
const MAX_SECONDS = 35, MAX_MB = 50;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

document.head.append(el("style", { textContent: `
  .upload-box{margin:1rem auto;max-width:32rem;padding:0 1rem}
  .upload-box summary{cursor:pointer;font-weight:bold;padding:.75rem 0}
  .upload-box label{display:block;margin:.6rem 0}
  .upload-box input,.upload-box select,.upload-box textarea{display:block;width:100%;box-sizing:border-box;font:inherit;padding:.4rem}
  .upload-box button{font:inherit;padding:.5rem 1rem;cursor:pointer}
  .coach-tag{display:inline-block;color:#fff;border-radius:4px;padding:.15rem .5rem;font-size:.85rem}
` }));

const field = (text, input) => el("label", {}, text, input);
const category = el("select", {}, ...CATEGORIES.map(([v, t]) => el("option", { value: v, textContent: t })));
const coach = el("select", {}, ...Object.keys(COACHES).map(n => el("option", { value: n, textContent: n })));
const title = el("input", { required: true, maxLength: 100 });
const description = el("textarea", { rows: 3, maxLength: 500 });
const file = el("input", { type: "file", accept: "video/mp4", required: true });
const password = el("input", { type: "password", required: true });
const button = el("button", { textContent: "Upload clip" });
const status = el("p", { role: "status" });

const form = el("form", {},
  field("Section", category), field("Your name", coach), field("Title", title),
  field("Description", description), field("MP4 clip (35 seconds max)", file), button, status);

// Password screen: the upload form stays hidden until the password is accepted
const unlockStatus = el("p", { role: "status" });
const unlockForm = el("form", {}, field("Password", password),
  el("button", { textContent: "Unlock uploads" }), unlockStatus);
const lockButton = el("button", { type: "button", textContent: "Lock uploads" });

function setUnlocked(open) {
  unlockForm.hidden = open;
  form.hidden = lockButton.hidden = !open;
}

unlockForm.addEventListener("submit", async event => {
  event.preventDefault();
  unlockStatus.textContent = "Checking…";
  const { error } = await db.auth.signInWithPassword({ email: COACH_EMAIL, password: password.value });
  unlockStatus.textContent = error ? "That password didn't work. Check it and try again." : "";
  if (!error) { unlockForm.reset(); setUnlocked(true); }
});

lockButton.addEventListener("click", async () => {
  await db.auth.signOut({ scope: "local" });
  setUnlocked(false);
});

setUnlocked(false);
db.auth.getSession().then(({ data }) => setUnlocked(Boolean(data.session)));

document.querySelector("main").prepend(el("details", { className: "upload-box" },
  el("summary", { textContent: "Coaches: add a clip" }), unlockForm, form, lockButton));

function duration(f) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(f);
    v.preload = "metadata";
    v.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(v.duration); };
    v.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This video can't be read. Export it as an MP4 (H.264).")); };
    v.src = url;
  });
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = "Uploading…";
  try {
    const f = file.files[0];
    if (f.type !== "video/mp4" || !f.name.toLowerCase().endsWith(".mp4")) throw new Error("Please choose an MP4 file.");
    if (f.size > MAX_MB * 1024 * 1024) throw new Error(`File is over ${MAX_MB} MB. Export it at 720p and try again.`);
    if (await duration(f) > MAX_SECONDS + 0.5) throw new Error("Clip is longer than 35 seconds. Trim it and try again.");

    const path = `${crypto.randomUUID()}.mp4`;
    const stored = await db.storage.from("clips").upload(path, f, { contentType: "video/mp4" });
    if (stored.error) throw stored.error;

    const saved = await db.from("clips").insert({
      category: category.value, coach: coach.value,
      title: title.value.trim(), description: description.value.trim(), path
    });
    if (saved.error) throw saved.error;

    form.reset();
    status.textContent = "Clip uploaded.";
    await loadClips();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

async function loadClips() {
  const { data, error } = await db.from("clips").select("*").order("created_at");
  if (error) { console.error(error); return; }
  document.querySelectorAll(".uploaded-clip").forEach(card => card.remove());
  for (const clip of data) {
    const index = CATEGORIES.findIndex(c => c[0] === clip.category);
    if (index < 0 || !libraries[index]) continue;
    const colour = COACHES[clip.coach] || "#555";
    const card = el("div", { className: "video-card uploaded-clip" },
      el("h3", { textContent: clip.title }),
      el("span", { className: "coach-tag", textContent: clip.coach }),
      el("p", { textContent: clip.description }),
      el("video", { controls: true, preload: "metadata",
        src: db.storage.from("clips").getPublicUrl(clip.path).data.publicUrl }));
    card.style.borderTop = `6px solid ${colour}`;
    card.querySelector(".coach-tag").style.background = colour;
    libraries[index].append(card);
  }
}

loadClips();