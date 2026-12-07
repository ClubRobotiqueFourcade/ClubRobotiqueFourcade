    function updateFieldCounters() {
      const pairs = [
        ["a-titre", "cnt-titre"],
        ["a-sujet", "cnt-sujet"],
        ["a-texte", "cnt-texte"],
        ["a-info", "cnt-info"]
      ];
      for (const [inputId, counterId] of pairs) {
        const el = document.getElementById(inputId);
        const cnt = document.getElementById(counterId);
        if (el && cnt) {
          cnt.textContent = `${el.value.length} car.`;
        }
      }
    }

    function renderDraftTagPicker() {
      const poolEl = document.getElementById("a-tag-pool");
      const counterEl = document.getElementById("a-tag-counter");
      const allAvailable = [...new Set([...state.customTagPool, ...POSTS.flatMap((p) => p.tags || [])])].sort((a, b) =>
        a.localeCompare(b, "fr")
      );

      const count = state.draftTags.size;
      counterEl.textContent = `${count} / 5 tag(s) affecté(s)`;
      counterEl.classList.toggle("full", count >= 5);

      if (!allAvailable.length) {
        poolEl.innerHTML = `<span class="tag-empty-hint">Aucun tag créé pour l'instant. Ajoutez le vôtre ci-dessous.</span>`;
        return;
      }

      poolEl.innerHTML = allAvailable
        .map((tag) => {
          const isOn = state.draftTags.has(tag);
          const disabled = !isOn && count >= 5 ? "disabled" : "";
          return `<button type="button" class="tag-btn ${isOn ? "on" : ""}" data-pick-tag="${esc(tag)}" ${disabled}>#${esc(tag)}</button>`;
        })
        .join("");

      poolEl.querySelectorAll("[data-pick-tag]").forEach((btn) => {
        btn.onclick = () => {
          const tag = btn.dataset.pickTag;
          if (state.draftTags.has(tag)) {
            state.draftTags.delete(tag);
          } else if (state.draftTags.size < 5) {
            state.draftTags.add(tag);
          }
          renderDraftTagPicker();
          renderActuPreview();
        };
      });
    }

    function readActuDraft() {
      const membre = formatReadableLine(document.getElementById("a-membre").value).text || state.profileName || "Membre";
      const date = document.getElementById("a-date").value || getLocalToday();
      const titre = formatReadableLine(document.getElementById("a-titre").value, { isTitleOrSubject: true }).text || "Nouvelle annonce du club";
      const sujet = formatReadableLine(document.getElementById("a-sujet").value, { isTitleOrSubject: true }).text || "Résumé du sujet de l'annonce...";
      const tags = [...state.draftTags];
      const infoDetail = formatReadableLine(document.getElementById("a-info").value, { addFinalPeriod: true }).text;
      const pageNote = formatReadableLine(document.getElementById("a-info-page").value, { addFinalPeriod: true }).text;
      const site = normalizeExternalSite(document.getElementById("a-info-site").value);
      const texte = formatReadableMultiline(document.getElementById("a-texte").value).text || "Aperçu de votre annonce...";
      const infos = infoDetail ? [{ date, membre, detail: infoDetail, pageNote, site }] : [];

      return {
        id: "preview",
        date,
        titre,
        sujet,
        membre,
        tags,
        texte,
        coverImage: draftCoverDataUrl || "",
        infos
      };
    }

    function renderActuPreview() {
      updateFieldCounters();
      const draft = readActuDraft();
      const previewEl = document.getElementById("a-preview");
      previewEl.innerHTML = buildPostCardHTML(draft, { interactive: false, isDraftPreview: true });

      previewEl.querySelectorAll(".file-open-btn").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          openFileInfo(getPostFileInfo(draft, true), "preview");
        };
      });
    }

    function initSpaceStars() {
      const canvas = document.getElementById("space-canvas");
      const ctx = canvas.getContext("2d", { alpha: true });
      let stars = [];
      let lastTime = performance.now();

      function buildStars() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = window.innerWidth;
        const h = window.innerHeight;
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const count = Math.min(165, Math.max(85, Math.floor((w * h) / 8200)));
        stars = Array.from({ length: count }, (_, i) => {
          const near = i % 3 === 0;
          const x = Math.random() * w;
          const y = Math.random() * h;
          return {
            x,
            y,
            ox: x,
            oy: y,
            r: near ? 1.85 + Math.random() * 1.45 : 0.95 + Math.random() * 1.05,
            baseAlpha: near ? 0.65 + Math.random() * 0.34 : 0.3 + Math.random() * 0.34,
            twinkleFreq: 0.0011 + Math.random() * 0.0018,
            phase: Math.random() * Math.PI * 2,
            vx: (Math.random() - 0.5) * (near ? 7.5 : 3.2),
            vy: (Math.random() - 0.5) * (near ? 7.5 : 3.2),
            depth: near ? 1 : 0.45
          };
        });
      }

      buildStars();
      window.addEventListener("resize", buildStars);

      function renderStars(now) {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const w = window.innerWidth;
        const h = window.innerHeight;
        ctx.clearRect(0, 0, w, h);

        if (state.starsEnabled) {
          const influenceRadius = 145;
          const normX = state.mouseActive ? (state.mouseX / Math.max(1, w) - 0.5) * 2 : 0;
          const normY = state.mouseActive ? (state.mouseY / Math.max(1, h) - 0.5) * 2 : 0;

          for (const s of stars) {
            s.ox += s.vx * dt;
            s.oy += s.vy * dt;

            if (s.ox < -16) s.ox = w + 16;
            if (s.ox > w + 16) s.ox = -16;
            if (s.oy < -16) s.oy = h + 16;
            if (s.oy > h + 16) s.oy = -16;

            let targetX = s.ox - normX * 16 * s.depth;
            let targetY = s.oy - normY * 16 * s.depth;
            let glow = 0;

            if (state.mouseActive) {
              const dx = targetX - state.mouseX;
              const dy = targetY - state.mouseY;
              const dist = Math.hypot(dx, dy);
              if (dist < influenceRadius && dist > 0.001) {
                const factor = 1 - dist / influenceRadius;
                const push = factor * factor * 24 * s.depth;
                targetX += (dx / dist) * push;
                targetY += (dy / dist) * push;
                glow = factor * 0.42;
              }
            }

            const follow = 1 - Math.exp(-10 * dt);
            s.x += (targetX - s.x) * follow;
            s.y += (targetY - s.y) * follow;

            const twinkle = 0.76 + 0.24 * Math.sin(now * s.twinkleFreq + s.phase);
            const alpha = Math.min(1, s.baseAlpha * twinkle + glow);

            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r + glow * 1.15, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
            ctx.fill();
          }
        }

        requestAnimationFrame(renderStars);
      }

      requestAnimationFrame(renderStars);
    }

    function initCursorVFX() {
      const canvas = document.getElementById("cursor-canvas");
      const ctx = canvas.getContext("2d", { alpha: true });
      const trail = [];
      const droplets = [];
      const ripples = [];
      const palette = ["232, 121, 249", "192, 132, 252", "168, 85, 247", "243, 232, 255"];

      let tipX = null;
      let tipY = null;
      let lastDroplet = 0;
      let lastTime = performance.now();

      function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.floor(window.innerWidth * dpr);
        canvas.height = Math.floor(window.innerHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      resize();
      window.addEventListener("resize", resize);

      function addDroplets(x, y, vxHint, vyHint, count) {
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 12 + Math.random() * 32;
          droplets.push({
            x: x + (Math.random() - 0.5) * 8,
            y: y + (Math.random() - 0.5) * 8,
            vx: Math.cos(angle) * speed + vxHint * 0.14,
            vy: Math.sin(angle) * speed + vyHint * 0.14,
            r: 1.8 + Math.random() * 2.6,
            rgb: palette[Math.floor(Math.random() * palette.length)],
            age: 0,
            life: 0.44 + Math.random() * 0.3,
            phase: Math.random() * Math.PI * 2
          });
        }
        if (droplets.length > 75) droplets.splice(0, droplets.length - 75);
      }

      function addRipple(x, y, maxR = 44) {
        ripples.push({
          x,
          y,
          r: 4,
          maxR,
          age: 0,
          life: 0.62
        });
        if (ripples.length > 16) ripples.shift();
      }

      window.addEventListener("mousemove", (e) => {
        const prevX = state.mouseX;
        const prevY = state.mouseY;
        state.mouseX = e.clientX;
        state.mouseY = e.clientY;
        state.mouseActive = true;

        if (tipX === null) {
          tipX = e.clientX;
          tipY = e.clientY;
        }

        if (!state.trailEnabled) return;
        const now = performance.now();
        const vx = prevX > -1000 ? e.clientX - prevX : 0;
        const vy = prevY > -1000 ? e.clientY - prevY : 0;
        const moveDist = Math.hypot(vx, vy);

        if (now - lastDroplet > 34 && moveDist > 4) {
          addDroplets(e.clientX, e.clientY, vx, vy, moveDist > 22 ? 2 : 1);
          lastDroplet = now;
        }
      }, { passive: true });

      window.addEventListener("mouseleave", () => {
        state.mouseActive = false;
      });

      window.addEventListener("click", (e) => {
        state.mouseX = e.clientX;
        state.mouseY = e.clientY;
        state.mouseActive = true;
        if (tipX === null) {
          tipX = e.clientX;
          tipY = e.clientY;
        }
        if (state.trailEnabled) {
          addDroplets(e.clientX, e.clientY, 0, 0, 6);
          addRipple(e.clientX, e.clientY, 52);
        }
      }, { passive: true });

      function draw(now) {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

        if (!state.trailEnabled) {
          requestAnimationFrame(draw);
          return;
        }

        for (let i = ripples.length - 1; i >= 0; i--) {
          const rp = ripples[i];
          rp.age += dt;
          if (rp.age >= rp.life) {
            ripples.splice(i, 1);
            continue;
          }
          const t = rp.age / rp.life;
          const easeOut = 1 - Math.pow(1 - t, 2.2);
          rp.r = 4 + (rp.maxR - 4) * easeOut;
          const alpha = (1 - t) * 0.4;

          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(232, 121, 249, ${alpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, (1 - t) * 2.2);
          ctx.stroke();
        }

        if (state.mouseActive && tipX !== null && tipY !== null) {
          const lerp = 1 - Math.exp(-22 * dt);
          tipX += (state.mouseX - tipX) * lerp;
          tipY += (state.mouseY - tipY) * lerp;

          const last = trail[trail.length - 1];
          if (!last || Math.hypot(tipX - last.x, tipY - last.y) > 1.8) {
            trail.push({ x: tipX, y: tipY, time: now });
            if (trail.length > 32) trail.shift();
          }

          const maxAge = 320;
          while (trail.length && now - trail[0].time > maxAge) {
            trail.shift();
          }

          if (trail.length > 1) {
            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";

            for (let i = 1; i < trail.length; i++) {
              const p0 = trail[i - 1];
              const p1 = trail[i];
              const progress = i / trail.length;
              const ageFade = Math.max(0, 1 - (now - p1.time) / maxAge);
              const wave = Math.sin(now * 0.008 + i * 0.55) * 1.3 * (1 - progress);
              const fade = ageFade * progress;
              if (fade <= 0.02) continue;

              const rgb = progress > 0.62 ? "232, 121, 249" : "168, 85, 247";
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y + wave * 0.6);
              ctx.lineTo(p1.x, p1.y + wave);
              ctx.strokeStyle = `rgba(${rgb}, ${(fade * 0.36).toFixed(3)})`;
              ctx.lineWidth = Math.max(2, fade * 12.5);
              ctx.stroke();
            }

            for (let i = 1; i < trail.length; i++) {
              const p0 = trail[i - 1];
              const p1 = trail[i];
              const progress = i / trail.length;
              const ageFade = Math.max(0, 1 - (now - p1.time) / maxAge);
              const wave = Math.sin(now * 0.008 + i * 0.55) * 1.0 * (1 - progress);
              const fade = ageFade * progress;
              if (fade <= 0.02) continue;

              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y + wave * 0.4);
              ctx.lineTo(p1.x, p1.y + wave * 0.7);
              ctx.strokeStyle = `rgba(243, 232, 255, ${(fade * 0.68).toFixed(3)})`;
              ctx.lineWidth = Math.max(1.2, fade * 5);
              ctx.stroke();
            }

            ctx.beginPath();
            ctx.moveTo(trail[0].x, trail[0].y);
            for (let i = 1; i < trail.length; i++) {
              const p = trail[i];
              const progress = i / trail.length;
              const wave = Math.sin(now * 0.008 + i * 0.55) * 0.75 * (1 - progress);
              ctx.lineTo(p.x, p.y + wave);
            }
            ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
          }
        }

        if (droplets.length) {
          for (let i = droplets.length - 1; i >= 0; i--) {
            const d = droplets[i];
            d.age += dt;
            if (d.age >= d.life) {
              droplets.splice(i, 1);
              continue;
            }
            const t = d.age / d.life;
            const driftX = Math.sin(now * 0.006 + d.phase) * 9 * dt;
            const driftY = Math.cos(now * 0.005 + d.phase) * 9 * dt + 8 * dt;
            d.x += d.vx * dt + driftX;
            d.y += d.vy * dt + driftY;
            d.vx *= Math.exp(-3.4 * dt);
            d.vy *= Math.exp(-3.4 * dt);

            const alpha = Math.pow(1 - t, 1.35) * 0.72;
            const radius = Math.max(0.7, d.r * (1 - t * 0.48));

            const grad = ctx.createRadialGradient(d.x, d.y, 0.2, d.x, d.y, radius * 1.6);
            grad.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`);
            grad.addColorStop(0.55, `rgba(${d.rgb}, ${alpha.toFixed(3)})`);
            grad.addColorStop(1, `rgba(${d.rgb}, 0)`);

            ctx.beginPath();
            ctx.arc(d.x, d.y, radius * 1.6, 0, Math.PI * 2);
            ctx.fillStyle = grad;
            ctx.fill();
          }
        }

        requestAnimationFrame(draw);
      }

      requestAnimationFrame(draw);
    }

    function getAllMembers() {
      const set = new Set(registeredMembers);
      for (const p of POSTS) {
        const m = getMembre(p);
        if (m) set.add(m);
        if (Array.isArray(p.infos)) {
          for (const inf of p.infos) {
            const im = inf?.membre ?? inf?.auteur;
            if (im) set.add(im);
          }
        }
      }
      return [...set].sort((a, b) => a.localeCompare(b, "fr"));
    }

    function renderSidebarLists() {
      const membres = getAllMembers();
      const sideMembersEl = document.getElementById("side-members-list");
      const sideMembersCount = document.getElementById("side-members-count");
      if (sideMembersCount) sideMembersCount.textContent = String(membres.length);

      if (!membres.length) {
        sideMembersEl.innerHTML = `<span class="tag-empty-hint" style="padding: 4px 6px;">Aucun membre pour le moment.</span>`;
      } else {
        sideMembersEl.innerHTML = membres
          .map((m) => {
            const isSelected = state.members.has(m);
            const count = POSTS.filter((p) => getMembre(p) === m).length;
            return `
              <button type="button" class="side-link-item ${isSelected ? "active" : ""}" data-side-member="${esc(m)}">
                <span>${esc(m)}</span>
                <span>${count}</span>
              </button>
            `;
          })
          .join("");

        sideMembersEl.querySelectorAll("[data-side-member]").forEach((btn) => {
          btn.onclick = () => {
            const m = btn.dataset.sideMember;
            if (state.members.has(m)) {
              state.members.delete(m);
            } else {
              state.members.add(m);
            }
            renderMembersDropdown();
            renderSidebarLists();
            renderFeed();
          };
        });
      }

      const sideBlogsEl = document.getElementById("side-blogs-list");
      const sideBlogsCount = document.getElementById("side-blogs-count");
      if (sideBlogsCount) sideBlogsCount.textContent = String(POSTS.length);

      const recentPosts = [...POSTS]
        .sort((a, b) => {
          const dComp = String(b.date || "").localeCompare(String(a.date || ""));
          if (dComp !== 0) return dComp;
          return String(b.id || "").localeCompare(String(a.id || ""));
        })
        .slice(0, 6);

      if (!recentPosts.length) {
        sideBlogsEl.innerHTML = `
          <button type="button" class="side-empty-cta" id="btn-side-new-blog">
            ✨ Créer le premier blog / annonce
          </button>
        `;
        const quickBtn = document.getElementById("btn-side-new-blog");
        if (quickBtn) {
          quickBtn.onclick = () => setCreateAnnonceOpen(true);
        }
      } else {
        sideBlogsEl.innerHTML = recentPosts.map((p) => {
          const title = p.titre || p.sujet || `Annonce #${p.id}`;
          const isActive = String(state.activeBlogId) === String(p.id);
          const { siteUrl, fileInfo } = resolveBlogTarget(p);
          const badgeHint = siteUrl
            ? `<span class="side-blog-pill">🌐 Site</span>`
            : fileInfo && fileInfo.name
              ? `<span class="side-blog-pill">📎 ${esc(fileInfo.name)}</span>`
              : `<span class="side-blog-pill">Ouvrir</span>`;

          return `
            <button type="button" class="side-blog-card ${isActive ? "active" : ""}" data-jump-post="${esc(p.id)}" title="Ouvrir : ${esc(title)}">
              <div class="side-blog-card-top">
                <span class="side-blog-author">${esc(getMembre(p))}</span>
                <span class="side-blog-arrow" aria-hidden="true">→</span>
              </div>
              <span class="side-blog-title">${esc(title)}</span>
              <div class="side-blog-foot">
                <span>${esc(formatDateFR(p.date))}</span>
                ${badgeHint}
              </div>
            </button>
          `;
        }).join("");

        sideBlogsEl.querySelectorAll("[data-jump-post]").forEach((btn) => {
          btn.onclick = () => {
            openBlogSiteOrPage(btn.dataset.jumpPost, { launchExternal: true });
          };
        });
      }
    }

    function renderMembersDropdown() {
      const listEl = document.getElementById("f-members");
      const labelEl = document.getElementById("dd-members-label");
      const membres = getAllMembers();

      for (const m of [...state.members]) {
        if (!membres.includes(m)) state.members.delete(m);
      }

      const selectedList = [...state.members];
      if (!selectedList.length) {
        labelEl.textContent = "Tous les membres";
      } else if (selectedList.length <= 2) {
        labelEl.textContent = `Membres : ${selectedList.join(", ")}`;
      } else {
        labelEl.textContent = `${selectedList.length} membres sélectionnés`;
      }

      if (!membres.length) {
        listEl.innerHTML = `<span class="tag-empty-hint" style="padding: 8px;">Aucun membre disponible.</span>`;
        return;
      }

      listEl.innerHTML = membres
        .map((m) => {
          const isChecked = state.members.has(m);
          return `
            <label class="dd-item ${isChecked ? "checked" : ""}">
              <input type="checkbox" class="dd-member-cb" value="${esc(m)}" ${isChecked ? "checked" : ""} />
              <span>${esc(m)}</span>
            </label>
          `;
        })
        .join("");

      listEl.querySelectorAll(".dd-member-cb").forEach((cb) => {
        cb.onchange = () => {
          const m = cb.value;
          if (cb.checked) {
            state.members.add(m);
          } else {
            state.members.delete(m);
          }
          renderMembersDropdown();
          renderSidebarLists();
          renderFeed();
        };
      });
    }

    function renderTagsBar() {
      const bar = document.getElementById("f-tags");
      const picked = document.getElementById("tags-picked");
      const allTags = [...new Set([...state.customTagPool, ...POSTS.flatMap((p) => p.tags || [])])].sort((a, b) =>
        a.localeCompare(b, "fr")
      );

      for (const t of [...state.tags]) {
        if (!allTags.includes(t)) state.tags.delete(t);
      }

      picked.textContent = `${state.tags.size} sélectionné(s)`;
      if (!allTags.length) {
        bar.innerHTML = `<span class="tag-empty-hint">Aucun tag créé pour l'instant.</span>`;
        return;
      }

      bar.innerHTML = allTags.map((t) => {
        const active = state.tags.has(t) ? "on" : "";
        return `<button type="button" class="tag-btn ${active}" data-tag="${esc(t)}">#${esc(t)}</button>`;
      }).join("");

      bar.querySelectorAll(".tag-btn").forEach((b) => {
        b.onclick = () => {
          const t = b.dataset.tag;
          state.tags.has(t) ? state.tags.delete(t) : state.tags.add(t);
          renderTagsBar();
          renderFeed();
        };
      });
    }

    function bindFeedOrPageEvents(container) {
      const today = getLocalToday();

      container.querySelectorAll(".info-membre").forEach((inp) => {
        inp.addEventListener("input", () => {
          inp.dataset.synced = "1";
        });
      });

      container.querySelectorAll(".info-jump-btn").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          openMemberPageFromInfo(btn.dataset.infoMember, btn.dataset.infoSite);
        };
      });

      container.querySelectorAll("article.post[data-interactive='true']").forEach((card) => {
        card.onclick = (e) => {
          if (e.target.closest("button, a, input, select, textarea, .tag-pill, .chip-membre, .add-info-form")) {
            return;
          }
          window.location.href = `article.html?id=${encodeURIComponent(card.dataset.id)}`;
        };
      });

      container.querySelectorAll("[data-open-blog-title]").forEach((titleEl) => {
        titleEl.onclick = (e) => {
          e.stopPropagation();
          window.location.href = `article.html?id=${encodeURIComponent(titleEl.dataset.openBlogTitle)}`;
        };
      });

      container.querySelectorAll(".file-open-btn").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const postId = btn.dataset.openPost;
          const post = POSTS.find((item) => String(item.id) === String(postId));
          if (!post) return;
          openFileInfo(getPostFileInfo(post, false), postId);
        };
      });

      container.querySelectorAll("[data-filter-membre]").forEach((chip) => {
        chip.onclick = (e) => {
          e.stopPropagation();
          const m = chip.dataset.filterMembre;
          state.members.has(m) ? state.members.delete(m) : state.members.add(m);
          renderMembersDropdown();
          renderSidebarLists();
          renderFeed();
        };
      });

      container.querySelectorAll("[data-filter-tag]").forEach((pill) => {
        pill.onclick = (e) => {
          e.stopPropagation();
          const t = pill.dataset.filterTag;
          state.tags.has(t) ? state.tags.delete(t) : state.tags.add(t);
          renderTagsBar();
          renderFeed();
        };
      });

      container.querySelectorAll(".btn-open-blog").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          window.location.href = `article.html?id=${encodeURIComponent(btn.dataset.id)}`;
        };
      });

      container.querySelectorAll(".btn-add-info").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const id = btn.dataset.id;
          state.openInfoForms.has(id) ? state.openInfoForms.delete(id) : state.openInfoForms.add(id);
          renderFeed();
          if (String(state.activeBlogId) === String(id)) renderBlogPage();
          const inputDetail = container.querySelector(`#info-form-${CSS.escape(id)} .info-detail`);
          if (state.openInfoForms.has(id) && inputDetail) inputDetail.focus();
        };
      });

      container.querySelectorAll(".btn-save-info").forEach((btn) => {
        btn.onclick = async (e) => {
          e.stopPropagation();
          const id = btn.dataset.id;
          const post = POSTS.find((item) => String(item.id) === String(id));
          const form = container.querySelector(`#info-form-${CSS.escape(id)}`);
          if (!post || !form) return;

          const membreRes = formatReadableLine(form.querySelector(".info-membre").value);
          const membre = membreRes.text || state.profileName || "Membre";
          const date = form.querySelector(".info-date").value || today;
          const detailRes = formatReadableLine(form.querySelector(".info-detail").value, { addFinalPeriod: true });
          const detail = detailRes.text;
          const pageNote = formatReadableLine(form.querySelector(".info-page-note")?.value || "", { addFinalPeriod: true }).text;
          const site = normalizeExternalSite(form.querySelector(".info-site")?.value || "");

          if (!detail) {
            const fb = form.querySelector(".info-feedback");
            if (fb) {
              fb.className = "info-feedback err";
              fb.textContent = "Écrivez une information avant de l'ajouter.";
            }
            return;
          }

          if (!cloudReady) { alert("Synchronisation indisponible : l’information n’a pas été ajoutée."); return; }
          btn.disabled = true;
          const { error } = await supabaseClient.rpc("crof_add_post_info", { post_id: String(id), info: { date, membre, detail, pageNote, site } });
          btn.disabled = false;
          if (error) { alert("Information non enregistrée : " + error.message); return; }
          state.highlightedPostId = id;
          await cloudLoadPosts();
          renderMembersDropdown();
          renderSidebarLists();
          renderFeed();
          if (String(state.activeBlogId) === String(id)) renderBlogPage();
          if (state.activeMemberPage) renderMemberPage();
        };
      });
    }

    function renderFeed() {
      syncProfileUI();
      syncBlogOnlyVisibility();
      const feed = document.getElementById("feed");
      const chosenTags = [...state.tags];
      const chosenMembers = [...state.members];
      const today = getLocalToday();

      const list = POSTS.filter((p) => {
        const tags = Array.isArray(p.tags) ? p.tags : [];
        const membre = getMembre(p);
        if (chosenMembers.length && !chosenMembers.includes(membre)) return false;
        if (chosenTags.length) {
          const matchTags = state.mode === "all"
            ? chosenTags.every((t) => tags.includes(t))
            : chosenTags.some((t) => tags.includes(t));
          if (!matchTags) return false;
        }
        return true;
      });

      document.getElementById("count").textContent = `${list.length} / ${POSTS.length} annonce(s)`;

      if (!list.length) {
        feed.innerHTML = `<div class="panel empty">${POSTS.length ? "Aucune annonce trouvée avec ces filtres." : "Aucune annonce publiée. Cliquez sur « + Nouvelle annonce » pour publier votre premier blog !"}</div>`;
        return;
      }

      feed.innerHTML = list.map((p) => buildPostCardHTML(p, { interactive: true, today })).join("");
      bindFeedOrPageEvents(feed);
    }

    function initSettings() {
      const spellChk = document.getElementById("opt-spell");
      const trailChk = document.getElementById("opt-trail");
      const starsChk = document.getElementById("opt-stars");
      const fontSel = document.getElementById("opt-font");
      const glowRange = document.getElementById("opt-glow");
      const themeButtons = Array.from(document.querySelectorAll("[data-theme-choice]"));
      const applyTheme = (theme, persist = true) => {
        const selected = ["violet", "blue", "light"].includes(theme) ? theme : "violet";
        const root = document.documentElement;
        root.setAttribute("data-theme", selected);
        const palettes = {
          violet: {bg:"#080414",card:"rgba(22,13,43,.92)",elev:"rgba(31,19,59,.97)",hover:"rgba(49,29,85,.98)",border:"rgba(192,132,252,.28)",strong:"rgba(216,180,254,.68)",text:"#f8fafc",muted:"#e2d9ff",dim:"#b39ddb",accent:"#a855f7",bright:"#f3e8ff",soft:"rgba(168,85,247,.18)",nebula:"radial-gradient(ellipse 75% 55% at 15% 15%,rgba(139,92,246,.30),transparent 65%),radial-gradient(ellipse 70% 55% at 85% 20%,rgba(217,70,239,.2),transparent 66%),linear-gradient(180deg,#080414,#100824 58%,#05020d)"},
          blue: {bg:"#06101f",card:"rgba(10,25,48,.95)",elev:"rgba(15,35,65,.98)",hover:"rgba(23,51,88,.98)",border:"rgba(96,165,250,.3)",strong:"rgba(147,197,253,.72)",text:"#eff6ff",muted:"#c8dcf7",dim:"#91a9c8",accent:"#3b82f6",bright:"#dbeafe",soft:"rgba(59,130,246,.18)",nebula:"radial-gradient(ellipse 75% 55% at 15% 15%,rgba(37,99,235,.32),transparent 65%),radial-gradient(ellipse 70% 55% at 85% 20%,rgba(6,182,212,.22),transparent 66%),linear-gradient(180deg,#06101f,#0a1c35 58%,#030914)"},
          light: {bg:"#eef2fb",card:"rgba(255,255,255,.96)",elev:"#ffffff",hover:"#f1edff",border:"rgba(100,116,139,.25)",strong:"rgba(124,58,237,.5)",text:"#172033",muted:"#39465c",dim:"#64748b",accent:"#7c3aed",bright:"#5b21b6",soft:"rgba(124,58,237,.1)",nebula:"radial-gradient(ellipse 75% 55% at 15% 15%,rgba(196,181,253,.6),transparent 65%),radial-gradient(ellipse 70% 55% at 85% 20%,rgba(147,197,253,.45),transparent 66%),linear-gradient(180deg,#f8f9ff,#edf2fb 58%,#e7ebf5)"}
        };
        const p = palettes[selected];
        const vars = {"--bg-base":p.bg,"--card":p.card,"--card-elev":p.elev,"--card-hover":p.hover,"--border":p.border,"--border-strong":p.strong,"--text":p.text,"--muted":p.muted,"--dim":p.dim,"--accent":p.accent,"--accent-bright":p.bright,"--accent-soft":p.soft};
        Object.entries(vars).forEach(([key,value]) => root.style.setProperty(key,value));
        const nebula = document.querySelector(".bg-nebula");
        if (nebula) nebula.style.background = p.nebula;
        document.body.style.backgroundColor = p.bg;
        document.body.style.color = p.text;
        themeButtons.forEach(button => button.setAttribute("aria-pressed",String(button.dataset.themeChoice === selected)));
        if (persist) { try { localStorage.setItem("crof_theme_v1",selected); } catch (err) { console.warn("Préférence thème non sauvegardée",err); } }
      };
      let savedTheme = "violet";
      try { savedTheme = localStorage.getItem("crof_theme_v1") || "violet"; } catch {}
      applyTheme(savedTheme,false);
      themeButtons.forEach(button => button.addEventListener("click",() => applyTheme(button.dataset.themeChoice)));
      const glowVal = document.getElementById("glow-val");

      spellChk.onchange = (e) => {
        state.autoSpellEnabled = e.target.checked;
        renderActuPreview();
      };
      trailChk.onchange = (e) => { state.trailEnabled = e.target.checked; };
      starsChk.onchange = (e) => { state.starsEnabled = e.target.checked; };
      fontSel.onchange = (e) => { document.documentElement.style.setProperty("--font-scale", e.target.value); };
      glowRange.oninput = (e) => {
        const pct = Number(e.target.value);
        glowVal.textContent = `${pct}%`;
        document.documentElement.style.setProperty("--violet-glow", String(pct / 100));
      };
    }

    document.addEventListener("DOMContentLoaded", () => {
      loadRegisteredMembers();
      subscribeToMemberChanges();
      initSpaceStars();
      initCursorVFX();
      initSettings();
      syncProfileUI();
      renderMembersDropdown();
      renderSidebarLists();
      renderTagsBar();
      renderFeed();
      renderBlogPage();

      window.addEventListener("storage", (e) => {
        if (e.key === STORAGE_KEY) {
          // Ne jamais remplacer les articles du serveur par un cache local.
        } else if (e.key === PROFILE_KEY) {
          const prof = loadProfile();
          state.profileName = prof.name;
          syncProfileUI();
          renderMembersDropdown();
          renderSidebarLists();
          renderFeed();
          renderBlogPage();
          renderActuPreview();
        }
      });

      document.querySelectorAll("[data-acc-target]").forEach((btn) => {
        btn.onclick = () => {
          const group = document.getElementById(btn.dataset.accTarget);
          if (!group) return;
          const isCollapsed = group.classList.toggle("collapsed");
          btn.setAttribute("aria-expanded", String(!isCollapsed));
        };
      });

      const applyProfileName = () => {
        const inputEl = document.getElementById("profile-name-input");
        const formatted = formatReadableLine(inputEl.value).text;
        if (!formatted) return;
        state.profileName = formatted;
        saveProfile(formatted);
        const membreField = document.getElementById("a-membre");
        if (membreField) membreField.value = formatted;
        document.querySelectorAll(".info-membre").forEach((inp) => {
          delete inp.dataset.synced;
        });
        syncProfileUI();
        renderMembersDropdown();
        renderSidebarLists();
        renderFeed();
        renderBlogPage();
        renderActuPreview();
      };

      document.getElementById("btn-save-profile").onclick = applyProfileName;
      document.getElementById("profile-name-input").addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          applyProfileName();
        }
      });

      document.getElementById("btn-open-my-page").onclick = () => {
        openMemberPageFromInfo(state.profileName || "Tony", "");
      };

      document.getElementById("btn-close-member-page").onclick = () => {
        state.activeMemberPage = null;
        renderMemberPage();
      };

      document.getElementById("btn-close-blog-page").onclick = () => {
        state.activeBlogId = null;
        renderBlogPage();
        renderSidebarLists();
        renderFeed();
      };

      document.getElementById("btn-profile-delete-post").onclick = () => {
        const sel = document.getElementById("profile-delete-select");
        if (!sel || !sel.value) return;
        deletePostById(sel.value);
      };

      document.getElementById("btn-profile-delete-all").onclick = () => {
        if (!POSTS.length) return;
        deleteAllPostsDefinitively();
      };

      document.getElementById("btn-dd-members").onclick = (e) => {
        e.stopPropagation();
        setMembersDropdownOpen(!state.membersDropdownOpen);
      };

      document.getElementById("btn-members-all").onclick = (e) => {
        e.stopPropagation();
        state.members = new Set(getAllMembers());
        renderMembersDropdown();
        renderSidebarLists();
        renderFeed();
      };

      document.getElementById("btn-members-clear").onclick = (e) => {
        e.stopPropagation();
        state.members.clear();
        renderMembersDropdown();
        renderSidebarLists();
        renderFeed();
      };

      document.addEventListener("click", (e) => {
        const ddWrap = document.getElementById("dd-members");
        if (state.membersDropdownOpen && ddWrap && !ddWrap.contains(e.target)) {
          setMembersDropdownOpen(false);
        }
      });

      const dateInput = document.getElementById("a-date");
      dateInput.value = getLocalToday();
      renderDraftTagPicker();
      renderActuPreview();

      const coverInput = document.getElementById("a-cover");
      const clearCoverBtn = document.getElementById("btn-clear-cover");
      const coverLabel = document.getElementById("a-cover-label");
      const fb = document.getElementById("a-feedback");

      coverInput.addEventListener("change", async (e) => {
        const f = e.target.files && e.target.files[0] ? e.target.files[0] : null;
        if (f && !f.type.startsWith("image/")) { coverInput.value = ""; return; }
        if (f && f.size > MAX_PERSIST_FILE_BYTES) { coverInput.value = ""; fb.className = "create-feedback err"; fb.textContent = "La photo doit faire moins de 1,5 Mo."; return; }
        state.draftCoverFile = f;
        draftCoverDataUrl = f ? await readFileAsDataUrl(f) : "";
        coverLabel.textContent = f ? f.name : "Aucune photo sélectionnée";
        clearCoverBtn.hidden = !f;
        renderActuPreview();
      });
      clearCoverBtn.addEventListener("click", () => { coverInput.value = ""; state.draftCoverFile = null; draftCoverDataUrl = ""; coverLabel.textContent = "Aucune photo sélectionnée"; clearCoverBtn.hidden = true; renderActuPreview(); });


      ["a-membre", "a-date", "a-titre", "a-sujet", "a-info", "a-info-page", "a-info-site", "a-texte"].forEach((id) => {
        document.getElementById(id).addEventListener("input", renderActuPreview);
        document.getElementById(id).addEventListener("change", renderActuPreview);
      });

      document.getElementById("btn-clear-draft").onclick = async () => {
        document.getElementById("a-membre").value = state.profileName || "";
        document.getElementById("a-titre").value = "";
        document.getElementById("a-sujet").value = "";
        document.getElementById("a-texte").value = "";
        document.getElementById("a-info").value = "";
        document.getElementById("a-info-page").value = "";
        document.getElementById("a-info-site").value = "";
        dateInput.value = getLocalToday();
        coverInput.value = "";
        state.draftCoverFile = null;
        draftCoverDataUrl = "";
        coverLabel.textContent = "Aucune photo sélectionnée";
        clearCoverBtn.hidden = true;
        state.draftTags.clear();
        fb.textContent = "";
        fb.className = "create-feedback";
        renderDraftTagPicker();
        renderActuPreview();
      };

      const newTagInput = document.getElementById("a-new-tag");
      const addCustomTag = () => {
        const clean = normalizeTag(newTagInput.value);
        if (!clean) return;
        state.customTagPool.add(clean);
        if (!state.draftTags.has(clean) && state.draftTags.size < 5) {
          state.draftTags.add(clean);
        }
        newTagInput.value = "";
        renderDraftTagPicker();
        renderTagsBar();
        renderActuPreview();
      };

      document.getElementById("btn-add-tag").onclick = addCustomTag;
      newTagInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addCustomTag();
        }
      });

      document.getElementById("btn-create-actu").onclick = () => {
        const panel = document.getElementById("create-actu-panel");
        setCreateAnnonceOpen(!panel.classList.contains("open"));
      };

      const closeAnnonceStudio = () => {
        setCreateAnnonceOpen(false);
        const createBtn = document.getElementById("btn-create-actu");
        if (createBtn) createBtn.focus();
      };

      document.getElementById("btn-close-annonce-top").onclick = closeAnnonceStudio;
      document.getElementById("btn-close-annonce-bottom").onclick = closeAnnonceStudio;

      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          if (state.membersDropdownOpen) {
            setMembersDropdownOpen(false);
            return;
          }
          const createPanel = document.getElementById("create-actu-panel");
          if (createPanel && createPanel.classList.contains("open")) {
            closeAnnonceStudio();
          }
        }
      });

      document.getElementById("btn-settings").onclick = () => {
        const panel = document.getElementById("settings-panel");
        setSettingsOpen(!panel.classList.contains("open"));
      };

      document.getElementById("btn-publish-actu").onclick = async () => {
        const membreRes = formatReadableLine(document.getElementById("a-membre").value);
        const membre = membreRes.text;
        const date = document.getElementById("a-date").value || getLocalToday();
        const titreRes = formatReadableLine(document.getElementById("a-titre").value, { isTitleOrSubject: true });
        const titre = titreRes.text;
        const sujetRes = formatReadableLine(document.getElementById("a-sujet").value, { isTitleOrSubject: true });
        const sujet = sujetRes.text;
        const tags = [...state.draftTags];
        const infoRes = formatReadableLine(document.getElementById("a-info").value, { addFinalPeriod: true });
        const infoDetail = infoRes.text;
        const pageNote = formatReadableLine(document.getElementById("a-info-page").value, { addFinalPeriod: true }).text;
        const site = normalizeExternalSite(document.getElementById("a-info-site").value);
        const texteRes = formatReadableMultiline(document.getElementById("a-texte").value);
        const texte = texteRes.text;

        const missing = [];
        if (!membre) missing.push("Membre");
        if (!sujet) missing.push("Sujet");
        if (!texte) missing.push("Contenu");
        if (!validTags(tags)) missing.push("1 à 5 tags");
        if (!state.draftCoverFile && !draftCoverDataUrl) missing.push("Photo d’introduction");

        if (missing.length) {
          fb.className = "create-feedback err";
          fb.textContent = `Champs requis manquants : ${missing.join(", ")}.`;
          return;
        }

        if (!cloudReady) { fb.className = "create-feedback err"; fb.textContent = "Synchronisation indisponible : l’article n’a pas été publié."; return; }
        const newId = `actu-${crypto.randomUUID()}`;
        const coverImage = draftCoverDataUrl || (state.draftCoverFile ? await readFileAsDataUrl(state.draftCoverFile) : "");
        if (!coverImage) { fb.className = "create-feedback err"; fb.textContent = "Impossible de lire la photo. Choisis une autre image."; return; }
        const infos = infoDetail ? [{ date, membre, detail: infoDetail, pageNote, site }] : [];

        const newPost = {
          id: newId,
          date,
          titre: titre || sujet,
          sujet,
          membre,
          tags,
          texte,
          coverImage,

          infos
        };

        const publishButton = document.getElementById("btn-publish-actu");
        publishButton.disabled = true;
        const { error: publishError } = await supabaseClient.from("posts").insert({ id: newId, data: newPost });
        publishButton.disabled = false;
        if (publishError) { fb.className = "create-feedback err"; fb.textContent = "Article non publié : " + publishError.message; return; }
        POSTS.unshift(newPost);
        state.highlightedPostId = newId;
        state.activeBlogId = null;
        savePosts();

        if (!state.profileName || state.profileName === "Tony") {
          state.profileName = membre;
          saveProfile(membre);
        }

        renderProfileDeleteSelect();
        renderMembersDropdown();
        renderSidebarLists();
        renderTagsBar();
        renderFeed();
        renderBlogPage();
        if (state.activeMemberPage) renderMemberPage();

        const correctedCount = [membreRes, titreRes, sujetRes, texteRes, infoRes].filter((r) => r.changed).length;
        fb.className = "create-feedback ok";
        fb.textContent = correctedCount
          ? `Annonce publiée par ${membre} (orthographe et ponctuation corrigées automatiquement).`
          : `Annonce publiée par ${membre} et ajoutée en tête du fil.`;

        document.getElementById("a-titre").value = "";
        document.getElementById("a-sujet").value = "";
        document.getElementById("a-texte").value = "";
        document.getElementById("a-info").value = "";
        document.getElementById("a-info-page").value = "";
        document.getElementById("a-info-site").value = "";
        coverInput.value = "";
        state.draftCoverFile = null;
        draftCoverDataUrl = "";
        coverLabel.textContent = "Aucune photo sélectionnée";
        clearCoverBtn.hidden = true;
        state.draftTags.clear();
        renderDraftTagPicker();
        renderActuPreview();
      };

      document.getElementById("f-mode").onchange = (e) => {
        state.mode = e.target.value;
        renderFeed();
      };

      document.getElementById("btn-reset").onclick = () => {
        state.members.clear();
        state.tags.clear();
        state.mode = "any";
        state.highlightedPostId = null;
        state.activeBlogId = null;
        document.getElementById("f-mode").value = "any";
        setMembersDropdownOpen(false);
        renderMembersDropdown();
        renderSidebarLists();
        renderTagsBar();
        renderFeed();
        renderBlogPage();
      };

      window.addEventListener("beforeunload", revokeAllBlobUrls);
    });
  