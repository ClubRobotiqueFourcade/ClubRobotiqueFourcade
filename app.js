const MESSAGES_URL = "messages.json";
const MIN_TAGS = 1;
const MAX_TAGS = 5;

const EXEMPLES_MESSAGES = [
  {
    id: "msg-001",
    date: "2026-12-03",
    emetteur: "Lucas",
    destinataires: ["Emma", "Noah"],
    tags: ["cdfr", "asserv", "test"],
    texte: "Premiers essais de déplacement et recalage capteurs. Tous les fichiers sont regroupés dans l'archive.",
    zip: "archives/essais-deplacement-001.zip"
  },
  {
    id: "msg-002",
    date: "2026-12-02",
    emetteur: "Emma",
    destinataires: ["Lucas"],
    tags: ["cao", "chassis", "v2"],
    texte: "Mise à jour des pièces imprimées en 3D et plan d'assemblage.",
    zip: "archives/chassis-v2.zip"
  },
  {
    id: "msg-003",
    date: "2026-12-01",
    emetteur: "Noah",
    destinataires: ["Lucas", "Emma", "Léa"],
    tags: ["electronique", "alim"],
    texte: "Schéma de distribution d'alimentation vérifié avec fusibles.",
    zip: ""
  }
];

let tousLesMessages = [];
let tagsSelectionnes = new Set();

const etat = {
  emetteur: "",
  destinataire: "",
  modeTags: "any" // "any" = au moins un tag, "all" = tous les tags sélectionnés
};

// Vérifie que le message contient entre 1 et 5 tags valides
function validerTags(tags) {
  if (!Array.isArray(tags)) return false;
  const propres = tags.map((t) => String(t).trim()).filter(Boolean);
  return propres.length >= MIN_TAGS && propres.length <= MAX_TAGS;
}

// Nettoie et normalise un message
function normaliserMessage(item, index) {
  const tags = Array.isArray(item.tags)
    ? item.tags.map((t) => String(t).trim()).filter(Boolean)
    : [];

  const destinataires = Array.isArray(item.destinataires)
    ? item.destinataires.map((d) => String(d).trim()).filter(Boolean)
    : item.destinataire
      ? [String(item.destinataire).trim()]
      : [];

  return {
    id: item.id || `msg-${index + 1}`,
    date: item.date || "",
    emetteur: String(item.emetteur || "Inconnu").trim(),
    destinataires,
    tags,
    tagsValides: validerTags(tags),
    texte: String(item.texte || item.message || "").trim(),
    zip: String(item.zip || "").trim()
  };
}

// Charge messages.json (ou utilise les exemples si absent)
async function chargerMessages() {
  try {
    const reponse = await fetch(MESSAGES_URL, { cache: "no-store" });
    if (!reponse.ok) {
      throw new Error(`HTTP ${reponse.status}`);
    }
    const donnees = await reponse.json();
    if (!Array.isArray(donnees) || donnees.length === 0) {
      return EXEMPLES_MESSAGES.map(normaliserMessage);
    }
    return donnees.map(normaliserMessage);
  } catch (erreur) {
    console.warn("Chargement de messages.json impossible, utilisation des exemples :", erreur);
    return EXEMPLES_MESSAGES.map(normaliserMessage);
  }
}

// Remplit les listes déroulantes émetteur et destinataire
function peuplerSelecteurs(messages) {
  const selectEmetteur = document.getElementById("filtre-emetteur");
  const selectDestinataire = document.getElementById("filtre-destinataire");

  const emetteurs = [...new Set(messages.map((m) => m.emetteur))].sort((a, b) =>
    a.localeCompare(b, "fr")
  );

  const destinataires = [
    ...new Set(messages.flatMap((m) => m.destinataires))
  ].sort((a, b) => a.localeCompare(b, "fr"));

  if (selectEmetteur) {
    selectEmetteur.innerHTML = `<option value="">Tous les émetteurs</option>`;
    for (const em of emetteurs) {
      const opt = document.createElement("option");
      opt.value = em;
      opt.textContent = em;
      selectEmetteur.appendChild(opt);
    }
  }

  if (selectDestinataire) {
    selectDestinataire.innerHTML = `<option value="">Tous les destinataires</option>`;
    for (const dest of destinataires) {
      const opt = document.createElement("option");
      opt.value = dest;
      opt.textContent = dest;
      selectDestinataire.appendChild(opt);
    }
  }
}

// Affiche les boutons/cases de sélection des tags disponibles
function afficherSelecteurTags(messages) {
  const conteneurTags = document.getElementById("filtre-tags");
  if (!conteneurTags) return;

  const tousLesTags = [
    ...new Set(messages.flatMap((m) => m.tags))
  ].sort((a, b) => a.localeCompare(b, "fr"));

  conteneurTags.innerHTML = "";

  if (tousLesTags.length === 0) {
    conteneurTags.textContent = "Aucun tag disponible.";
    return;
  }

  for (const tag of tousLesTags) {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "tag-btn" + (tagsSelectionnes.has(tag) ? " actif" : "");
    bouton.textContent = `#${tag}`;
    bouton.setAttribute("aria-pressed", tagsSelectionnes.has(tag) ? "true" : "false");

    bouton.addEventListener("click", () => {
      if (tagsSelectionnes.has(tag)) {
        tagsSelectionnes.delete(tag);
      } else {
        tagsSelectionnes.add(tag);
      }
      afficherSelecteurTags(tousLesMessages);
      rendreMessages();
    });

    conteneurTags.appendChild(bouton);
  }
}

// Applique les filtres sélectionnés
function filtrerMessages(messages) {
  const selectionTags = [...tagsSelectionnes];

  return messages.filter((msg) => {
    if (!msg.tagsValides) return false;

    if (etat.emetteur && msg.emetteur !== etat.emetteur) {
      return false;
    }

    if (etat.destinataire && !msg.destinataires.includes(etat.destinataire)) {
      return false;
    }

    if (selectionTags.length > 0) {
      if (etat.modeTags === "all") {
        const aTousLesTags = selectionTags.every((t) => msg.tags.includes(t));
        if (!aTousLesTags) return false;
      } else {
        const aAuMoinsUnTag = selectionTags.some((t) => msg.tags.includes(t));
        if (!aAuMoinsUnTag) return false;
      }
    }

    return true;
  });
}

// Échappe le texte pour éviter l'injection HTML
function echapperHTML(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

// Affiche la liste des messages filtrés
function rendreMessages() {
  const liste = document.getElementById("liste-messages");
  const compteur = document.getElementById("compteur-messages");
  if (!liste) return;

  const messagesInvalides = tousLesMessages.filter((m) => !m.tagsValides);
  const filtres = filtrerMessages(tousLesMessages);

  if (compteur) {
    let info = `${filtres.length} message(s) affiché(s)`;
    if (messagesInvalides.length > 0) {
      info += ` (${messagesInvalides.length} ignoré(s) : doit contenir entre ${MIN_TAGS} et ${MAX_TAGS} tags)`;
    }
    compteur.textContent = info;
  }

  if (filtres.length === 0) {
    liste.innerHTML = `<p class="vide">Aucun message ne correspond aux filtres sélectionnés.</p>`;
    return;
  }

  liste.innerHTML = filtres
    .map((msg) => {
      const destinatairesTexte =
        msg.destinataires.length > 0
          ? msg.destinataires.map(echapperHTML).join(", ")
          : "Aucun";

      const tagsHTML = msg.tags
        .map((t) => `<span class="badge-tag">#${echapperHTML(t)}</span>`)
        .join(" ");

      const lienZipHTML = msg.zip
        ? `<a class="lien-zip" href="${echapperHTML(msg.zip)}" download>Télécharger l'archive (.zip)</a>`
        : `<span class="sans-zip">Aucune archive jointe</span>`;

      return `
        <article class="carte-message">
          <header class="carte-entete">
            <div>
              <strong>De :</strong> ${echapperHTML(msg.emetteur)}
              <span> → </span>
              <strong>Pour :</strong> ${destinatairesTexte}
            </div>
            <time datetime="${echapperHTML(msg.date)}">${echapperHTML(msg.date)}</time>
          </header>
          <p class="carte-texte">${echapperHTML(msg.texte)}</p>
          <div class="carte-tags">${tagsHTML}</div>
          <footer class="carte-pied">${lienZipHTML}</footer>
        </article>
      `;
    })
    .join("");
}

// Branche les événements des contrôles
function initialiserEvenements() {
  const selectEmetteur = document.getElementById("filtre-emetteur");
  const selectDestinataire = document.getElementById("filtre-destinataire");
  const selectModeTags = document.getElementById("mode-tags");
  const btnReset = document.getElementById("reset-filtres");

  selectEmetteur?.addEventListener("change", (e) => {
    etat.emetteur = e.target.value;
    rendreMessages();
  });

  selectDestinataire?.addEventListener("change", (e) => {
    etat.destinataire = e.target.value;
    rendreMessages();
  });

  selectModeTags?.addEventListener("change", (e) => {
    etat.modeTags = e.target.value === "all" ? "all" : "any";
    rendreMessages();
  });

  btnReset?.addEventListener("click", () => {
    etat.emetteur = "";
    etat.destinataire = "";
    etat.modeTags = "any";
    tagsSelectionnes.clear();

    if (selectEmetteur) selectEmetteur.value = "";
    if (selectDestinataire) selectDestinataire.value = "";
    if (selectModeTags) selectModeTags.value = "any";

    afficherSelecteurTags(tousLesMessages);
    rendreMessages();
  });
}

// Démarrage de l'application
async function demarrer() {
  initialiserEvenements();
  tousLesMessages = await chargerMessages();
  peuplerSelecteurs(tousLesMessages);
  afficherSelecteurTags(tousLesMessages);
  rendreMessages();
}

document.addEventListener("DOMContentLoaded", demarrer);  
