
  const supabaseClient = window.supabase.createClient(
    "https://dbinjblyliqhvwxzitbq.supabase.co",
    "sb_publishable__EpTmaj0rtsvZ00p8m-G7w_-fC7TqrC"
  );

    let registeredMembers = [];

    async function loadRegisteredMembers() {
      const { data, error } = await supabaseClient
        .from("profiles")
        .select("username")
        .order("username", { ascending: true });

      if (error) {
        console.error("Impossible de charger la liste des membres :", error.message);
        return;
      }

      registeredMembers = (data || [])
        .map((profile) => String(profile.username || "").trim())
        .filter(Boolean);
      renderSidebarLists();
    }

    function subscribeToMemberChanges() {
      supabaseClient
        .channel("profiles-sidebar-live")
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "profiles"
        }, loadRegisteredMembers)
        .subscribe();
    }
    const STORAGE_KEY = "crf_annonces_v1";
    const PROFILE_KEY = "crf_profil_v1";
    const MAX_PERSIST_FILE_BYTES = 1.5 * 1024 * 1024;

    function getLocalToday() {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, "0");
      const d = String(now.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }

    function formatDateFR(isoDate) {
      const raw = String(isoDate || "").trim();
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
      if (!match) return raw || "Date inconnue";
      const [, year, month, day] = match;
      return `${day}/${month}/${year}`;
    }

    function normalizeExternalSite(rawUrl) {
      const s = String(rawUrl || "").trim();
      if (!s) return "";
      if (/^https?:\/\//i.test(s)) return s;
      if (/^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(s)) return `https://${s}`;
      return "";
    }

    const sessionBlobUrls = new Map();
    let draftCoverDataUrl = "";
    let lastFileStatusMessage = "";

    function revokeBlobUrl(key) {
      const k = String(key ?? "");
      const existing = sessionBlobUrls.get(k);
      if (existing) {
        URL.revokeObjectURL(existing);
        sessionBlobUrls.delete(k);
      }
    }

    function revokeAllBlobUrls() {
      for (const [key] of sessionBlobUrls.entries()) {
        revokeBlobUrl(key);
      }
    }

    function sanitizeStoredPosts(list) {
      if (!Array.isArray(list)) return [];
      return list.filter((p) => {
        if (!p || typeof p !== "object") return false;
        const id = String(p.id || "");
        const membre = String(p.membre || p.auteur || "").trim();
        const titre = String(p.titre || "").trim();
        const isSeedExample =
          (id === "1" && membre === "Lucas" && titre.toLowerCase().includes("châssis")) ||
          (id === "2" && membre === "Emma" && titre.toLowerCase().includes("capteur")) ||
          (id === "3" && membre === "Noah" && titre.toLowerCase().includes("alimentation"));
        return !isSeedExample;
      });
    }

    function createRoboticsDemoArticle() {
      return {
        id: "robotique-atelier-decouverte-2026",
        date: "2026-12-07",
        titre: "Dans les coulisses de notre atelier robotique",
        sujet: "Comment naît un robot : mécanique, électronique, programmation et essais.",
        membre: "Club Robotique",
        tags: ["robotique", "atelier", "electronique", "programmation", "3D"],
        texte: "Bienvenue dans notre atelier ! Un robot est le résultat du travail de toute une équipe. Nous commençons par imaginer sa mission, puis nous concevons son châssis, installons ses moteurs et ses capteurs, avant de programmer ses déplacements. Chaque étape demande de la précision, de la créativité et beaucoup de tests. Voici un aperçu des éléments qui donnent vie à nos machines.",
        fichier: "",
        infos: [],
        coverImage: "https://images.unsplash.com/photo-1485827404703-89b55fcc595e?auto=format&fit=crop&w=1400&q=85",
        gallery: [
          {
            heading: "1. Concevoir la structure",
            text: "Le châssis est le squelette du robot. Il doit être assez solide pour supporter les composants, tout en restant léger pour faciliter les déplacements. La conception 3D permet de tester les formes et de préparer les pièces avant leur fabrication.",
            image: "https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1200&q=85",
            alt: "Travail de conception et de prototypage en atelier",
            caption: "La conception et le prototypage permettent de passer de l'idée à une pièce réelle."
          },
          {
            heading: "2. Installer l'électronique",
            text: "Les moteurs assurent le mouvement, tandis que les capteurs donnent des informations au robot. La carte électronique relie ces éléments et distribue les commandes. Un câblage propre et bien repéré facilite les réglages et le dépannage.",
            image: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?auto=format&fit=crop&w=1200&q=85",
            alt: "Composants électroniques et travail technique",
            caption: "Moteurs, capteurs et carte de commande travaillent ensemble."
          },
          {
            heading: "3. Programmer et tester",
            text: "Le programme transforme une consigne en actions : avancer, tourner, détecter un obstacle ou s'arrêter. Les essais servent à mesurer les résultats, repérer les erreurs et améliorer progressivement le comportement du robot.",
            image: "https://images.unsplash.com/photo-1535378620166-273708d44e4c?auto=format&fit=crop&w=1200&q=85",
            alt: "Robot en phase de test",
            caption: "Chaque essai aide l'équipe à rendre le robot plus fiable."
          }
        ]
      };
    }

    function loadInitialPosts() {
      try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch { return []; }
    }
    const POSTS = loadInitialPosts();
    let cloudReady = false;
    let currentCloudUser = null;
    let reloadTimer = null;
    const IMPORT_KEY = "crof_cloud_import_done_v1";

    function isAdminMembre() {
      return !!currentCloudUser && String(currentCloudUser.email || "").toLowerCase() === "robotique.fourcade@gmail.com";
    }
    function cloudMessage(message) {
      let box = document.getElementById("cloud-sync-message");
      if (!box) {
        box = document.createElement("div");
        box.id = "cloud-sync-message";
        box.setAttribute("role", "status");
        box.style.cssText = "padding:12px;background:#33194d;color:white;text-align:center;position:relative;z-index:9999";
        document.body.prepend(box);
      }
      box.textContent = message;
      box.hidden = !message;
    }
    // Les anciennes données locales restent intactes comme sauvegarde.
    function savePosts() {}
    async function importLocalPosts() {
      if (!isAdminMembre() || localStorage.getItem(IMPORT_KEY) === "1") return;
      const copy = POSTS.slice();
      for (const post of copy) {
        if (!post || !post.id) throw new Error("Un article local n'a pas d'identifiant. Il est conservé sur cet appareil.");
        const { error } = await supabaseClient.rpc("crof_import_post", { post_id: String(post.id), post_data: post });
        if (error) throw error;
      }
      localStorage.setItem(IMPORT_KEY, "1");
    }
    async function cloudLoadPosts() {
      let rows = [], from = 0;
      while (true) {
        const { data, error } = await supabaseClient.from("posts").select("id,data,created_at")
          .order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, from + 499);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < 500) break;
        from += 500;
      }
      const next = rows.map(row => row.data).filter(p => p && typeof p === "object");
      POSTS.splice(0, POSTS.length, ...next);
      savePosts();
      rerenderAllViews();
    }
    function rerenderAllViews() {
      renderProfileDeleteSelect(); renderMembersDropdown(); renderSidebarLists();
      renderTagsBar(); renderFeed(); renderBlogPage();
      if (state.activeMemberPage) renderMemberPage();
      syncProfileUI();
    }
    function scheduleCloudReload() {
      if (!cloudReady) return;
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => cloudLoadPosts().catch(e => cloudMessage("Synchronisation interrompue : " + e.message)), 500);
    }
    async function initCloudPosts() {
      try {
        cloudMessage("Connexion et synchronisation des articles…");
        const { data, error } = await supabaseClient.auth.getUser();
        if (error || !data.user) throw new Error("Connecte-toi à ton compte pour synchroniser les articles.");
        currentCloudUser = data.user;
        await importLocalPosts();
        await cloudLoadPosts();
        cloudReady = true;
        cloudMessage("");
        supabaseClient.channel("posts-live-v2")
          .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, scheduleCloudReload)
          .subscribe();
        renderProfileDeleteSelect();
        window.addEventListener("focus", scheduleCloudReload);
        setInterval(() => { if (!document.hidden) scheduleCloudReload(); }, 30000);
      } catch (e) {
        cloudReady = false;
        cloudMessage("Articles non synchronisés. Les données locales sont conservées. " + (e.message || "Réessaie plus tard."));
        console.error("Synchronisation des articles :", e);
      }
    }
    document.addEventListener("DOMContentLoaded", initCloudPosts);

    function loadProfile() {
      try {
        const raw = localStorage.getItem(PROFILE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.name === "string" && parsed.name.trim()) {
            return { name: parsed.name.trim() };
          }
        }
      } catch {
        // Ignore
      }
      return { name: "Tony" };
    }

    function saveProfile(name) {
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify({ name }));
      } catch {
        // Ignore
      }
    }

    function readFileAsDataUrl(file) {
      return new Promise((resolve) => {
        if (!file || file.size > MAX_PERSIST_FILE_BYTES) {
          resolve("");
          return;
        }
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(file);
      });
    }

    const SPELL_REPLACEMENTS = [
      [/\b(bonjou+r+|bjr)\b/gi, "bonjour"],
      [/\b(bonsou+r+|bsr)\b/gi, "bonsoir"],
      [/\b(medae|mdae|mde|mdame|mesdames?\s+et\s+monsieu+r*)\b/gi, "mesdames"],
      [/\b(monsieu+r*|msieu+r*|mnsieu+r*|mr)\b/gi, "monsieur"],
      [/\b(apero|apéro)\b/gi, "apéro"],
      [/\b(reunion|réunion)\b/gi, "réunion"],
      [/\b(probleme|problème)\b/gi, "problème"],
      [/\b(problemes|problèmes)\b/gi, "problèmes"],
      [/\b(bientot|bientôt)\b/gi, "bientôt"],
      [/\b(deja|déjà)\b/gi, "déjà"],
      [/\b(apres|après)\b/gi, "après"],
      [/\b(tres|très)\b/gi, "très"],
      [/\b(ca)\b/gi, "ça"],
      [/\b(cela)\b/gi, "cela"],
      [/\b(svp|stp)\b/gi, "s'il vous plaît"],
      [/\b(rdv)\b/gi, "rendez-vous"],
      [/\b(equipe|équipe)\b/gi, "équipe"],
      [/\b(equipes|équipes)\b/gi, "équipes"],
      [/\b(atelier|atélier)\b/gi, "atelier"],
      [/\b(ateliers|atliers)\b/gi, "ateliers"],
      [/\b(materiel|matériel)\b/gi, "matériel"],
      [/\b(batterie|baterie)\b/gi, "batterie"],
      [/\b(batteries|bateries)\b/gi, "batteries"],
      [/\b(capteur|capteurr)\b/gi, "capteur"],
      [/\b(capteurs|capteurss)\b/gi, "capteurs"],
      [/\b(chassis|châssis)\b/gi, "châssis"],
      [/\b(moteur|moteurr)\b/gi, "moteur"],
      [/\b(moteurs|moteurss)\b/gi, "moteurs"],
      [/\b(message|mesage)\b/gi, "message"],
      [/\b(messages|mesages)\b/gi, "messages"],
      [/\b(merci|mercii+)\b/gi, "merci"],
      [/\b(salut|saluu+t+)\b/gi, "salut"]
    ];

    function matchCase(source, target) {
      if (!source) return target;
      if (source === source.toUpperCase() && source.length > 1) return target.toUpperCase();
      if (source[0] === source[0].toUpperCase()) {
        return target.charAt(0).toUpperCase() + target.slice(1);
      }
      return target;
    }

    function applySpellAndPunctuation(raw, { isTitleOrSubject = false, addFinalPeriod = false } = {}) {
      const original = String(raw ?? "");
      let s = original.replace(/\r\n?/g, "\n").trim();
      if (!s) return { text: "", changed: false };

      s = s.replace(/[ \t]{2,}/g, " ");
      s = s.replace(/\s+([,.;:!?…])/g, "$1");
      s = s.replace(/([,;:])([^\s\d\n])/g, "$1 $2");
      s = s.replace(/([.!?…])([A-Za-zÀ-ÿ])/g, "$1 $2");
      s = s.replace(/([!?])\1+/g, "$1");
      s = s.replace(/\.{4,}/g, "...");
      s = s.replace(/([A-Za-zÀ-ÿ])\1{2,}/g, (_, ch) => ch + ch);

      for (const [pattern, replacement] of SPELL_REPLACEMENTS) {
        s = s.replace(pattern, (matched) => matchCase(matched, replacement));
      }

      s = s.charAt(0).toUpperCase() + s.slice(1);
      s = s.replace(/([.!?…]\s+|\n+)([a-zà-ÿ])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);

      if (addFinalPeriod && s.length >= 2) {
        if (!/[.!?…:;]$/.test(s)) {
          s += ".";
        }
      } else if (isTitleOrSubject) {
        s = s.replace(/\.+$/, "");
      }

      s = s.replace(/[ \t]{2,}/g, " ").trim();
      return { text: s, changed: s !== original.trim() };
    }

    function formatReadableLine(raw, options = {}) {
      if (!state.autoSpellEnabled) {
        let s = String(raw ?? "").replace(/\r\n?/g, "\n").trim();
        if (!s) return { text: "", changed: false };
        s = s.replace(/[ \t]{2,}/g, " ");
        s = s.charAt(0).toUpperCase() + s.slice(1);
        return { text: s, changed: false };
      }
      return applySpellAndPunctuation(raw, options);
    }

    function formatReadableMultiline(raw) {
      const original = String(raw ?? "");
      const cleaned = original.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (!cleaned) return { text: "", changed: false };

      if (!state.autoSpellEnabled) {
        const basic = cleaned
          .split("\n")
          .map((line) => {
            const t = line.trim().replace(/[ \t]{2,}/g, " ");
            return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
          })
          .join("\n");
        return { text: basic, changed: false };
      }

      let anyChanged = false;
      const lines = cleaned.split("\n").map((line, idx, arr) => {
        const trimmed = line.trim();
        if (!trimmed) return "";
        const nextLine = arr[idx + 1]?.trim() || "";
        const isEndOfBlock = !nextLine || /[.!?…:]$/.test(trimmed);
        const res = applySpellAndPunctuation(trimmed, {
          isTitleOrSubject: false,
          addFinalPeriod: isEndOfBlock
        });
        if (res.changed) anyChanged = true;
        return res.text;
      });

      const finalText = lines.join("\n").trim();
      return { text: finalText, changed: anyChanged || finalText !== original.trim() };
    }

    const initialProfile = loadProfile();

    const state = {
      profileName: initialProfile.name,
      activeBlogId: null,
      activeMemberPage: null,
      members: new Set(),
      membersDropdownOpen: false,
      mode: "any",
      tags: new Set(),
      draftTags: new Set(),
      customTagPool: new Set(),
      openInfoForms: new Set(),
      highlightedPostId: null,
      draftCoverFile: null,
      autoSpellEnabled: true,
      trailEnabled: true,
      starsEnabled: true,
      mouseX: -9999,
      mouseY: -9999,
      mouseActive: false
    };

    const esc = (s) => {
      const d = document.createElement("div");
      d.textContent = String(s ?? "");
      return d.innerHTML;
    };
    const normalizeTag = (t) => String(t || "").trim().toLowerCase().replace(/^#+/, "");
    const validTags = (t) => Array.isArray(t) && t.length >= 1 && t.length <= 5;
    const getMembre = (p) => p.membre ?? p.auteur ?? p.emetteur ?? "Membre";

    function formatFileSize(bytes) {
      if (typeof bytes !== "number" || Number.isNaN(bytes) || bytes <= 0) return "";
      if (bytes < 1024) return `${bytes} o`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
      return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
    }

    function getPostFileInfo(p) {
      if (p.fichier && typeof p.fichier === "object") {
        const name = p.fichier.nom || p.fichier.name || "";
        const sizeLabel = p.fichier.tailleLabel || formatFileSize(p.fichier.taille);
        const href = sessionBlobUrls.get(String(p.id)) || p.fichier.dataUrl || p.fichier.href || "";
        return { name, sizeLabel, href, downloadName: name };
      }
      const raw = p.fichier ?? p.zip ?? "";
      if (!raw) return { name: "", sizeLabel: "", href: "", downloadName: "" };
      const name = String(raw);
      const href = sessionBlobUrls.get(String(p.id)) || "";
      return { name, sizeLabel: "", href, downloadName: name.split("/").pop() || name };
    }

    function openFileInfo(info, postId = "") {
      if (!info || !info.name) return;
      if (!info.href) {
        lastFileStatusMessage = `Fichier « ${info.name} » : contenu non conservé (re-sélectionnez le fichier si besoin).`;
        state.highlightedPostId = postId || state.highlightedPostId;
        renderFeed();
        renderBlogPage();
        return;
      }
      lastFileStatusMessage = "";
      if (info.href.startsWith("data:")) {
        fetch(info.href)
          .then((res) => res.blob())
          .then((blob) => {
            const tempUrl = URL.createObjectURL(blob);
            window.open(tempUrl, "_blank", "noopener,noreferrer");
            setTimeout(() => URL.revokeObjectURL(tempUrl), 20000);
          })
          .catch(() => {
            window.open(info.href, "_blank", "noopener,noreferrer");
          });
        return;
      }
      window.open(info.href, "_blank", "noopener,noreferrer");
    }

    function renderFileSlotHTML(p, isDraftPreview = false) {
      const info = getPostFileInfo(p, isDraftPreview);

      if (!info.name) {
        return `<span>Aucun fichier joint</span>`;
      }

      const sizePart = info.sizeLabel ? `<span class="file-size-hint">(${esc(info.sizeLabel)})</span>` : "";
      const postIdAttr = isDraftPreview ? "preview" : String(p.id || "");
      const openBtn = `<button type="button" class="file-open-btn" data-open-post="${esc(postIdAttr)}" data-draft="${isDraftPreview ? "1" : "0"}">Ouvrir</button>`;
      const linkPart = info.href
        ? `<a class="file-link" href="${esc(info.href)}" download="${esc(info.downloadName)}">📎 ${esc(info.name)}</a>`
        : `<span>📎 ${esc(info.name)}</span>`;
      const statusNote = !isDraftPreview && lastFileStatusMessage && String(state.highlightedPostId) === String(p.id)
        ? `<span class="file-status-note">${esc(lastFileStatusMessage)}</span>`
        : "";

      return `<span class="file-actions">${openBtn} ${linkPart}${sizePart}${statusNote}</span>`;
    }

    function resolveBlogTarget(post) {
      if (!post) return { siteUrl: "", fileInfo: null };
      const fileInfo = getPostFileInfo(post, false);
      let siteUrl = "";

      if (Array.isArray(post.infos)) {
        for (const inf of post.infos) {
          const candidate = normalizeExternalSite(inf?.site);
          if (candidate) {
            siteUrl = candidate;
            break;
          }
        }
      }
      if (!siteUrl && post.site) {
        siteUrl = normalizeExternalSite(post.site);
      }

      return { siteUrl, fileInfo };
    }

    function syncBlogOnlyVisibility() {
      const isBlogPageOpen = Boolean(state.activeBlogId && POSTS.some((p) => String(p.id) === String(state.activeBlogId)));
      const filterPanel = document.getElementById("filter-panel");
      const feedEl = document.getElementById("feed");
      if (filterPanel) filterPanel.classList.toggle("hidden-during-blog-view", isBlogPageOpen);
      if (feedEl) feedEl.classList.toggle("hidden-during-blog-view", isBlogPageOpen);
    }

    function openBlogSiteOrPage(blogId, options = {}) {
      const { launchExternal = true } = options;
      const post = POSTS.find((p) => String(p.id) === String(blogId));
      if (!post) return;

      state.activeBlogId = post.id;
      state.highlightedPostId = post.id;
      syncBlogOnlyVisibility();
      renderBlogPage();
      renderSidebarLists();

      const { siteUrl, fileInfo } = resolveBlogTarget(post);

      if (launchExternal) {
        if (siteUrl) {
          window.open(siteUrl, "_blank", "noopener,noreferrer");
        } else if (fileInfo && fileInfo.name && fileInfo.href) {
          openFileInfo(fileInfo, post.id);
        }
      }

      const panel = document.getElementById("blog-page-panel");
      if (panel) {
        panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }

    function renderBlogPage() {
      const panel = document.getElementById("blog-page-panel");
      const titleEl = document.getElementById("blog-page-title");
      const subEl = document.getElementById("blog-page-sub");
      const bodyEl = document.getElementById("blog-page-body");
      const extraBtn = document.getElementById("btn-reopen-blog-target");
      if (!panel || !titleEl || !subEl || !bodyEl || !extraBtn) return;

      const post = POSTS.find((p) => String(p.id) === String(state.activeBlogId));
      if (!post) {
        state.activeBlogId = null;
        panel.classList.remove("open");
        syncBlogOnlyVisibility();
        return;
      }

      panel.classList.add("open");
      syncBlogOnlyVisibility();
      const membre = getMembre(post);
      titleEl.textContent = post.titre || post.sujet || `Blog #${post.id}`;
      subEl.textContent = `Publié par ${membre} le ${formatDateFR(post.date)}`;

      const { siteUrl, fileInfo } = resolveBlogTarget(post);
      if (siteUrl) {
        extraBtn.hidden = false;
        extraBtn.textContent = "🌐 Ouvrir le site du blog";
        extraBtn.onclick = () => window.open(siteUrl, "_blank", "noopener,noreferrer");
      } else if (fileInfo && fileInfo.name) {
        extraBtn.hidden = false;
        extraBtn.textContent = `📄 Ouvrir ${fileInfo.name}`;
        extraBtn.onclick = () => openFileInfo(fileInfo, post.id);
      } else {
        extraBtn.hidden = true;
      }

      const galleryHTML = Array.isArray(post.gallery) && post.gallery.length
        ? `
          <section class="robotics-article-gallery" aria-label="Dossier photo robotique">
            <div class="robotics-gallery-intro">
              <span class="article-preview-label">DOSSIER DU CLUB</span>
              <h2>Les étapes de fabrication</h2>
              <p>Découvrez les grandes étapes qui permettent de donner vie à un robot.</p>
            </div>
            ${post.gallery.map((item) => `
              <article class="robotics-gallery-item">
                <img src="${esc(item.image)}" alt="${esc(item.alt || item.heading || "Photo robotique")}" loading="lazy">
                <div class="robotics-gallery-copy">
                  <h3>${esc(item.heading || "")}</h3>
                  <p>${esc(item.text || "")}</p>
                  ${item.caption ? `<p class="robotics-gallery-caption">${esc(item.caption)}</p>` : ""}
                </div>
              </article>
            `).join("")}
            <div class="robotics-article-conclusion">
              <h3>La robotique, un travail d'équipe</h3>
              <p>Imaginer, construire, programmer, tester et recommencer : c'est cette démarche collective qui fait progresser chaque projet. À bientôt dans l'atelier !</p>
            </div>
          </section>
        `
        : "";
      bodyEl.innerHTML = buildPostCardHTML(post, { interactive: true, isDedicatedBlogView: true, today: getLocalToday() }) + galleryHTML;
      bindFeedOrPageEvents(bodyEl);
    }

    function renderMemberPage() {
      const panel = document.getElementById("member-page-panel");
      const titleEl = document.getElementById("member-page-title");
      const subEl = document.getElementById("member-page-sub");
      const siteLinkEl = document.getElementById("member-page-site-link");
      const contentEl = document.getElementById("member-page-content");
      if (!panel || !titleEl || !subEl || !siteLinkEl || !contentEl) return;

      const memberName = state.activeMemberPage;
      if (!memberName) {
        panel.classList.remove("open");
        return;
      }

      panel.classList.add("open");
      titleEl.textContent = `Page de ${memberName}`;

      const memberInfos = [];
      let foundSite = "";
      for (const p of POSTS) {
        if (Array.isArray(p.infos)) {
          for (const inf of p.infos) {
            const owner = inf.membre || inf.auteur || getMembre(p);
            if (owner.toLowerCase() === memberName.toLowerCase()) {
              const normalizedSite = normalizeExternalSite(inf.site);
              if (normalizedSite && !foundSite) foundSite = normalizedSite;
              memberInfos.push({
                postTitle: p.titre || p.sujet || `Annonce #${p.id}`,
                detail: inf.detail || "",
                pageNote: inf.pageNote || "",
                site: normalizedSite,
                date: inf.date || p.date
              });
            }
          }
        }
      }

      const memberPosts = POSTS.filter((p) => getMembre(p).toLowerCase() === memberName.toLowerCase());
      subEl.textContent = `${memberInfos.length} information(s) créée(s) • ${memberPosts.length} annonce(s)`;

      if (foundSite) {
        siteLinkEl.href = foundSite;
        siteLinkEl.textContent = `🌐 Son site : ${foundSite.replace(/^https?:\/\//i, "")}`;
        siteLinkEl.hidden = false;
      } else {
        siteLinkEl.hidden = true;
      }

      const cards = [];
      for (const inf of memberInfos) {
        cards.push(`
          <div class="member-mini-card">
            <strong>Info sur « ${esc(inf.postTitle)} »</strong>
            <p>${esc(inf.detail)}${inf.pageNote ? `\n\nPage perso : ${esc(inf.pageNote)}` : ""}${inf.site ? `\nSite : ${esc(inf.site)}` : ""}</p>
          </div>
        `);
      }
      for (const p of memberPosts) {
        cards.push(`
          <div class="member-mini-card">
            <strong>Annonce : ${esc(p.titre || p.sujet)}</strong>
            <p>${esc(p.texte)}</p>
          </div>
        `);
      }

      if (!cards.length) {
        cards.push(`
          <div class="member-mini-card">
            <strong>Espace personnel de ${esc(memberName)}</strong>
            <p>Publiez une annonce ou ajoutez une information pour enrichir cette page ou lier un site web.</p>
          </div>
        `);
      }

      contentEl.innerHTML = cards.join("");
    }

    function openMemberPageFromInfo(memberName, rawSiteUrl) {
      const cleanName = String(memberName || "").trim() || "Membre";
      const normalizedSite = normalizeExternalSite(rawSiteUrl);
      state.activeMemberPage = cleanName;
      renderMemberPage();

      const panel = document.getElementById("member-page-panel");
      if (panel) {
        panel.scrollIntoView({ behavior: "smooth", block: "start" });
      }

      if (normalizedSite) {
        window.open(normalizedSite, "_blank", "noopener,noreferrer");
      }
    }

    function renderProfileDeleteSelect() {// La suppression est réservée au compte administrateur authentifié.
const isAdmin = isAdminMembre();
const deleteBox = document.querySelector(".profile-delete-box");
if (deleteBox) deleteBox.hidden = !isAdmin;
if (!isAdmin) return;
      const sel = document.getElementById("profile-delete-select");
      const btn = document.getElementById("btn-profile-delete-post");
      const btnAll = document.getElementById("btn-profile-delete-all");
      if (!sel || !btn || !btnAll) return;

      const prevValue = sel.value;
      if (!POSTS.length) {
        sel.innerHTML = `<option value="">Aucun blog / annonce</option>`;
        sel.disabled = true;
        btn.disabled = true;
        btnAll.disabled = true;
        return;
      }

      sel.disabled = false;
      btn.disabled = false;
      btnAll.disabled = false;
      sel.innerHTML = POSTS.map((p) => {
        const title = p.titre || p.sujet || `Annonce #${p.id}`;
        const owner = getMembre(p);
        return `<option value="${esc(p.id)}">${esc(owner)} — ${esc(title)}</option>`;
      }).join("");

      if (prevValue && POSTS.some((p) => String(p.id) === String(prevValue))) {
        sel.value = prevValue;
      }
    }

    async function deletePostsFromCloud(ids) {
      if (!cloudReady || !isAdminMembre()) { alert("La suppression est réservée à l’administrateur connecté et nécessite la synchronisation."); return; }
      if (!ids.length || !confirm(ids.length === 1 ? "Supprimer cet article pour tous les membres ?" : `Supprimer ${ids.length} articles pour tous les membres ?`)) return;
      try {
        const { data, error } = await supabaseClient.rpc("crof_delete_posts", { post_ids: ids });
        if (error) throw error;
        if (data !== ids.length) throw new Error("La suppression n’a pas pu être confirmée pour tous les articles.");
        await cloudLoadPosts();
      } catch (e) { alert("Suppression non confirmée : " + e.message); }
    }
    function deletePostById(postId) { return deletePostsFromCloud([String(postId)]); }
    function deleteAllPostsDefinitively() { return deletePostsFromCloud(POSTS.map(p => String(p.id))); }

    function syncProfileUI() {
      const name = state.profileName || "Tony";
      const nameDisplay = document.getElementById("profile-name-display");
      if (nameDisplay) nameDisplay.textContent = name;

      const inputEl = document.getElementById("profile-name-input");
      if (inputEl && document.activeElement !== inputEl) {
        inputEl.value = name;
      }

      const membreField = document.getElementById("a-membre");
      if (membreField && document.activeElement !== membreField && !membreField.value.trim()) {
        membreField.value = name;
      }

      const myPostsCount = POSTS.filter((p) => getMembre(p).toLowerCase() === name.toLowerCase()).length;
      const totalInfosCount = POSTS.reduce((acc, p) => acc + (Array.isArray(p.infos) ? p.infos.length : 0), 0);
      const statsEl = document.getElementById("profile-summary-stats");
      if (statsEl) {
        statsEl.textContent = `${myPostsCount} annonce(s) • ${totalInfosCount} info(s)`;
      }

      renderProfileDeleteSelect();

      document.querySelectorAll(".info-membre").forEach((inp) => {
        if (document.activeElement !== inp && inp.dataset.synced !== "1") {
          inp.value = name;
        }
      });
    }

    function setMembersDropdownOpen(open) {
      state.membersDropdownOpen = Boolean(open);
      const wrap = document.getElementById("dd-members");
      const btn = document.getElementById("btn-dd-members");
      const parentPanel = wrap ? wrap.closest(".panel") : null;
      if (wrap) wrap.classList.toggle("open", state.membersDropdownOpen);
      if (parentPanel) parentPanel.classList.toggle("has-open-dd", state.membersDropdownOpen);
      if (btn) btn.setAttribute("aria-expanded", String(state.membersDropdownOpen));
    }

    function setCreateAnnonceOpen(open) {
      const panel = document.getElementById("create-actu-panel");
      const btn = document.getElementById("btn-create-actu");
      const isOpen = Boolean(open);
      panel.classList.toggle("open", isOpen);
      if (btn) btn.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        setMembersDropdownOpen(false);
        syncProfileUI();
        renderDraftTagPicker();
        renderActuPreview();
        document.getElementById("a-membre").focus();
      }
    }

    function setSettingsOpen(open) {
      const panel = document.getElementById("settings-panel");
      const btn = document.getElementById("btn-settings");
      const isOpen = Boolean(open);
      panel.classList.toggle("open", isOpen);
      if (btn) btn.setAttribute("aria-expanded", String(isOpen));
      if (isOpen) {
        setMembersDropdownOpen(false);
      }
    }

    function buildOneSentenceSummary(post) {
      const source = String(post?.sujet || post?.texte || post?.titre || "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!source) return "Découvrez les projets et les actualités de notre club robotique.";
      let sentence = source.split(/(?<=[.!?…])\s+/)[0] || source;
      sentence = sentence.charAt(0).toLocaleUpperCase("fr") + sentence.slice(1);
      if (!/[.!?…]$/.test(sentence)) sentence += ".";
      if (sentence.length > 155) sentence = sentence.slice(0, 151).trimEnd().replace(/[ ,;:]+$/, "") + "…";
      return sentence;
    }
    // Crée une illustration SVG originale, indépendante de la photo ou du fichier joint.
    function buildArticleThumbnail(post) {
      const source = [post?.titre, post?.sujet, post?.texte, ...(Array.isArray(post?.tags) ? post.tags : [])]
        .filter(Boolean).join(" ").toLowerCase();
      const themes = [
        { keys: ["electron", "circuit", "capteur", "carte", "alim"], label: "ÉLECTRONIQUE", a: "#06b6d4", b: "#2563eb", icon: "circuit" },
        { keys: ["cao", "3d", "piece", "chassis", "impression"], label: "CONCEPTION 3D", a: "#a78bfa", b: "#7c3aed", icon: "cube" },
        { keys: ["competition", "cdfr", "coupe", "match", "defi"], label: "COMPÉTITION", a: "#f97316", b: "#db2777", icon: "star" },
        { keys: ["code", "programm", "logiciel", "python", "arduino"], label: "PROGRAMMATION", a: "#22c55e", b: "#0f766e", icon: "code" }
      ];
      const theme = themes.find((item) => item.keys.some((key) => source.includes(key))) ||
        { label: "ROBOTIQUE", a: "#a855f7", b: "#2563eb", icon: "robot" };
      let hash = 0;
      for (let i = 0; i < source.length; i++) hash = (hash * 31 + source.charCodeAt(i)) >>> 0;
      const shift = hash % 36;
      const dots = Array.from({ length: 12 }, (_, i) => {
        const x = 18 + ((i * 37 + shift) % 284);
        const y = 16 + ((i * 23 + shift * 3) % 148);
        return `<circle cx="${x}" cy="${y}" r="${i % 3 === 0 ? 2.4 : 1.4}" fill="white" opacity=".42"/>`;
      }).join("");
      const icon = theme.icon === "circuit"
        ? '<path d="M112 76h22l12-12h22m-56 34h35l13 13h24m-72-1h-17l-12 12H70" fill="none" stroke="white" stroke-width="5" stroke-linecap="round"/><circle cx="170" cy="64" r="5" fill="white"/><circle cx="184" cy="111" r="5" fill="white"/>'
        : theme.icon === "cube"
        ? '<path d="m150 49 42 23v48l-42 24-42-24V72z M108 72l42 24 42-24M150 96v48" fill="none" stroke="white" stroke-width="5" stroke-linejoin="round"/>'
        : theme.icon === "star"
        ? '<path d="m150 42 14 29 32 5-23 22 6 32-29-15-29 15 6-32-23-22 32-5z" fill="none" stroke="white" stroke-width="5" stroke-linejoin="round"/>'
        : theme.icon === "code"
        ? '<path d="m130 62-27 28 27 28m40-56 27 28-27 28m-8-69-24 82" fill="none" stroke="white" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'
        : '<rect x="113" y="58" width="74" height="62" rx="18" fill="none" stroke="white" stroke-width="5"/><path d="M150 43v15m-18 25h1m34 0h1m-28 18h20m-47-21h-9m92 0h9" stroke="white" stroke-width="5" stroke-linecap="round"/>';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180">
        <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${theme.a}"/><stop offset="1" stop-color="${theme.b}"/></linearGradient><radialGradient id="glow"><stop stop-color="white" stop-opacity=".28"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient></defs>
        <rect width="320" height="180" rx="18" fill="url(#g)"/><circle cx="255" cy="35" r="105" fill="url(#glow)"/>
        <path d="M0 145 95 75l56 42 72-58 97 71v50H0z" fill="#08051b" opacity=".18"/>
        ${dots}${icon}<text x="18" y="161" fill="white" font-family="Arial,sans-serif" font-size="12" font-weight="700" letter-spacing="2">${theme.label}</text>
        <path d="M18 170h284" stroke="white" stroke-opacity=".45" stroke-width="2"/>
      </svg>`;
      return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
    }

    function buildPostCardHTML(p, options = {}) {
      const { interactive = true, isDraftPreview = false, isDedicatedBlogView = false, today = getLocalToday() } = options;
      const membre = getMembre(p);
      const tags = Array.isArray(p.tags) ? p.tags : [];
      const infos = Array.isArray(p.infos) ? p.infos : [];
      const isFormOpen = interactive && state.openInfoForms.has(p.id);
      const isHighlighted = interactive && (String(state.highlightedPostId) === String(p.id) || String(state.activeBlogId) === String(p.id));
      const fileSlotHTML = renderFileSlotHTML(p, isDraftPreview);

      const infosHTML = infos.length
        ? `
          <div class="infos-box">
            <p class="infos-title">Infos complémentaires (${infos.length}) — cliquer pour ouvrir la page du membre</p>
            <ul class="infos-list">
              ${infos.map((inf) => {
                const owner = inf.membre || inf.auteur || membre;
                const siteUrl = normalizeExternalSite(inf.site);
                return `
                  <li>
                    <button type="button" class="info-jump-btn" data-info-member="${esc(owner)}" data-info-site="${esc(siteUrl)}" title="Ouvrir la page de ${esc(owner)}${siteUrl ? ` puis son site (${esc(siteUrl)})` : ""}">${esc(inf.detail)}</button>
                    ${siteUrl ? `<span class="info-site-tag">🌐 Site</span>` : ""}
                    <span class="info-meta">— ${esc(owner)}${inf.date ? ` (${esc(formatDateFR(inf.date))})` : ""}</span>
                  </li>
                `;
              }).join("")}
            </ul>
          </div>
        `
        : "";

      const tagsHTML = tags.length
        ? `
          <div class="post-tags">
            ${tags.map((t) => `<span class="tag-pill" data-filter-tag="${esc(t)}" title="Filtrer par #${esc(t)}">#${esc(t)}</span>`).join("")}
          </div>
        `
        : "";

      const blogActionBtn = interactive && !isDedicatedBlogView
        ? `<button type="button" class="btn btn-sm btn-open-blog" data-id="${esc(p.id)}">Lire l’article complet →</button>`
        : "";

      const footerRightHTML = interactive
        ? `
          <div class="post-bot-right">
            <span class="file-slot">${fileSlotHTML}</span>
            ${blogActionBtn}
            <button type="button" class="btn btn-sm btn-add-info" data-id="${esc(p.id)}">+ Info</button>
          </div>
        `
        : `
          <div class="post-bot-right">
            <span class="file-slot">${fileSlotHTML}</span>
          </div>
        `;

      const infoFormHTML = interactive
        ? `
          <div class="add-info-form ${isFormOpen ? "open" : ""}" id="info-form-${esc(p.id)}">
            <div class="grid-2" style="margin-bottom: 8px;">
              <div>
                <label>Membre de l'info (sa page)</label>
                <input type="text" class="info-membre" value="${esc(state.profileName || membre)}" />
              </div>
              <div>
                <label>Date</label>
                <input type="date" class="info-date" value="${esc(today)}" />
              </div>
            </div>
            <div style="margin-bottom: 8px;">
              <label>Nouvelle information à ajouter (correction auto activée)</label>
              <input type="text" class="info-detail" placeholder="Ex. Mesure validée ou précision..." />
            </div>
            <div class="grid-2" style="margin-bottom: 8px;">
              <div>
                <label>Note sur sa page dédiée (optionnel)</label>
                <input type="text" class="info-page-note" placeholder="Ex. Détails et photos sur sa page..." />
              </div>
              <div>
                <label>Son site web (optionnel)</label>
                <input type="url" class="info-site" placeholder="Ex. https://son-site.fr" />
              </div>
            </div>
            <div style="margin-top: 8px; display: flex; gap: 8px; flex-wrap: wrap;">
              <button type="button" class="btn btn-sm btn-grad btn-save-info" data-id="${esc(p.id)}">Ajouter l'info</button>
            </div>
            <div class="info-feedback" id="info-fb-${esc(p.id)}"></div>
          </div>
        `
        : "";

const summaryLine = buildOneSentenceSummary(p);
      const thumbnailSrc = buildArticleThumbnail(p);
      const photoHTML = `<section class="article-preview" aria-label="Résumé de l'article">
        <img class="article-thumbnail" data-open-blog-title="${esc(p.id)}" src="${esc(p.coverImage || thumbnailSrc)}" alt="Ouvrir l’article : ${esc(p.titre || p.sujet || "Article robotique")}" loading="lazy">
        <div class="article-preview-copy">
          <span class="article-preview-label">EN UNE PHRASE</span>
          <p class="article-preview-summary">${esc(summaryLine)}</p>
        </div>
      </section>`;      const titleClass = interactive && !isDedicatedBlogView ? "post-title post-title-link" : "post-title";

      return `
        <article class="post ${isHighlighted ? "just-published" : ""}" data-id="${esc(p.id)}" data-interactive="${interactive && !isDedicatedBlogView ? "true" : "false"}">
          <div class="post-top">
            <div class="who">
              <span class="badge-annonce">Annonce</span>
              <span class="role-lbl">Membre</span>
              <button type="button" class="chip-membre" data-filter-membre="${esc(membre)}" title="Filtrer par ${esc(membre)}">${esc(membre)}</button>
            </div>
            <span class="date-badge" title="Date : ${esc(p.date)}">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="16" y1="2" x2="16" y2="6"></line>
                <line x1="8" y1="2" x2="8" y2="6"></line>
                <line x1="3" y1="10" x2="21" y2="10"></line>
              </svg>
              <span>${esc(formatDateFR(p.date))}</span>
            </span>
          </div>
          ${photoHTML}
          ${p.titre ? `<h2 class="${titleClass}" data-open-blog-title="${esc(p.id)}">${esc(p.titre)}</h2>` : ""}
${isDedicatedBlogView || isDraftPreview ? `
            ${p.sujet ? `<p class="post-sujet"><strong>Sujet :</strong> <span>${esc(p.sujet)}</span></p>` : ""}
            <p class="post-body">${esc(p.texte)}</p>
          ` : `
            <button type="button" class="btn btn-sm btn-open-blog article-read-more" data-id="${esc(p.id)}">Lire l’article complet →</button>
          `}
          ${infosHTML}
          ${tagsHTML}
          <div class="post-bot">
            <span>${tags.length} tag(s) • ${infos.length} info(s)</span>
            ${footerRightHTML}
          </div>
          ${infoFormHTML}
        </article>
      `;
    }

