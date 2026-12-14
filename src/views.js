/* PanoLab — görevler, quiz, öğretmen sayfaları */
(function (root) {
  'use strict';
  const PL = root.PL; const { h, store, toast, modal, shareModal, decode, uid } = root.UI;

  const Views = {
    init() {
      this.tasksEl = document.getElementById('view-tasks');
      this.quizEl = document.getElementById('view-quiz');
      this.teachEl = document.getElementById('view-teacher');
      this.renderTasks(); this.renderQuizList(); this.renderTeacher();
    },

    /* ---------- görevler ---------- */
    allTasks() { return [...PL.TASKS, ...store.get('tasks', [])]; },
    renderTasks() {
      const el = this.tasksEl; if (!el) return;
      const stars = store.get('stars', {});
      const total = PL.TASKS.length * 3; const got = PL.TASKS.reduce((s, t) => s + (stars[t.id] || 0), 0);
      el.innerHTML = '';
      const card = t => {
        const n = stars[t.id] || 0;
        const name = t.circuit ? (PL.PRESETS.find(p => p.id === t.circuit) || {}).name : (t.circuitData && t.circuitData.name);
        return h('button', { class: 'tcard' + (n ? ' solved' : ''), onclick: () => root.Lab.openTask(t) },
          h('div', { class: 'tcard-top' }, h('span', { class: 'lvl l' + (t.level || 1) }, 'Seviye ' + (t.level || 1)), h('span', { class: 'stars', 'aria-label': n + ' yıldız' }, '★'.repeat(n) + '☆'.repeat(3 - n))),
          h('h4', null, t.title), h('p', null, t.story), h('span', { class: 'small muted' }, name || ''));
      };
      el.append(h('div', { class: 'page-head' },
        h('div', null, h('h2', null, 'Arıza bulma görevleri'), h('p', { class: 'muted' }, 'Her görevde devre bozuk gelir. Çalıştırın, ölçü aletiyle ölçün ve arızalı elemanı ya da teli işaretleyin. Ölçmeden tahmin etmek yıldız kaybettirir.')),
        h('div', { class: 'score' }, h('b', null, got + ' / ' + total), h('span', null, 'yıldız'))));
      el.append(h('div', { class: 'grid-cards' }, PL.TASKS.map(card)));
      const mine = store.get('tasks', []);
      if (mine.length) {
        el.append(h('h3', { class: 'sec-title' }, 'Öğretmen görevleri'));
        el.append(h('div', { class: 'grid-cards' }, mine.map(t => card(t))));
      }
    },
    nextTask(id) {
      const all = this.allTasks(); const i = all.findIndex(t => t.id === id);
      const n = all[i + 1];
      if (n) root.Lab.openTask(n); else { toast('Tüm görevleri tamamladınız!', 'ok'); root.App.go('tasks'); }
    },

    /* ---------- quiz ---------- */
    allQuizzes() { return [PL.QUIZ, ...store.get('quizzes', [])]; },
    renderQuizList() {
      const el = this.quizEl; el.innerHTML = '';
      const best = store.get('quizBest', {});
      el.append(h('div', { class: 'page-head' }, h('div', null, h('h2', null, 'Quiz'), h('p', { class: 'muted' }, 'Sorulardaki devreler canlıdır. Cevaplamadan önce devreyi çalıştırıp deneyebilirsiniz.'))));
      el.append(h('div', { class: 'grid-cards' }, this.allQuizzes().map(q => h('button', { class: 'tcard', onclick: () => this.playQuiz(q) },
        h('div', { class: 'tcard-top' }, h('span', { class: 'lvl l1' }, q.questions.length + ' soru'), best[q.id] != null ? h('span', { class: 'chip ok' }, 'En iyi: ' + best[q.id] + '/' + q.questions.length) : null),
        h('h4', null, q.title), h('p', null, q.author ? 'Hazırlayan: ' + q.author : 'PanoLab soru bankası')))));
    },
    playQuiz(quiz) {
      root.App.go('quiz', true);
      const el = this.quizEl; const st = { i: 0, score: 0, answers: [] };
      let mini = null;
      const show = () => {
        el.innerHTML = '';
        if (mini) { mini.stop(); mini = null; }
        if (st.i >= quiz.questions.length) return finish();
        const q = quiz.questions[st.i];
        const opts = h('div', { class: 'qopts' });
        const fb = h('div', { class: 'qfb', role: 'status' });
        let answered = false;
        q.opts.forEach((o, k) => opts.append(h('button', { class: 'qopt', onclick: e => {
          if (answered) return; answered = true;
          const ok = k === q.a; if (ok) st.score++;
          st.answers.push({ k, ok });
          opts.querySelectorAll('.qopt').forEach((b, j) => { b.classList.add(j === q.a ? 'right' : j === k ? 'wrong' : 'dim'); b.disabled = true; });
          fb.append(h('b', null, ok ? 'Doğru.' : 'Yanlış.'), ' ', q.ex || '',
            h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { st.i++; show(); } }, st.i < quiz.questions.length - 1 ? 'Sonraki soru' : 'Sonucu gör')));
          void e;
        } }, h('span', { class: 'qletter' }, 'ABCD'[k]), h('span', null, o))));
        const body = h('div', { class: 'quiz-q' + (q.circuit ? ' with-c' : '') },
          h('div', { class: 'qmain' },
            h('div', { class: 'qcount' }, quiz.title + ' · Soru ' + (st.i + 1) + ' / ' + quiz.questions.length),
            h('div', { class: 'qprog' }, h('i', { style: 'width:' + (st.i / quiz.questions.length * 100) + '%' })),
            h('h3', { class: 'qtext' }, q.q), opts, fb));
        if (q.circuit) {
          const host = h('div', { class: 'qboard' });
          body.append(h('div', { class: 'qside' }, h('div', { class: 'small muted' }, 'Canlı devre: butonlara basarak deneyin'), host));
          const c = PL.getPreset(q.circuit) || (quiz.circuits && quiz.circuits[q.circuit] && JSON.parse(JSON.stringify(quiz.circuits[q.circuit])));
          if (c) requestAnimationFrame(() => (mini = MiniSim(host, c)));
        }
        el.append(h('div', { class: 'page-head' }, h('button', { class: 'btn ghost small', onclick: () => { if (mini) mini.stop(); this.renderQuizList(); } }, '← Quiz listesi')), body);
      };
      const finish = () => {
        const best = store.get('quizBest', {}); best[quiz.id] = Math.max(best[quiz.id] || 0, st.score); store.set('quizBest', best);
        const pct = Math.round(st.score / quiz.questions.length * 100);
        el.innerHTML = '';
        el.append(h('div', { class: 'quiz-end' },
          h('div', { class: 'big-score' }, st.score + ' / ' + quiz.questions.length), h('p', { class: 'muted' }, '%' + pct + ' başarı'),
          h('ol', { class: 'review' }, quiz.questions.map((q, i) => h('li', { class: st.answers[i] && st.answers[i].ok ? 'ok' : 'bad' }, h('b', null, q.q), h('div', { class: 'small' }, 'Doğru cevap: ' + q.opts[q.a])))),
          h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => this.playQuiz(quiz) }, 'Tekrar çöz'), h('button', { class: 'btn', onclick: () => this.renderQuizList() }, 'Quiz listesi'))));
        this.renderQuizListLater = true;
      };
      show();
    },

    /* ---------- öğretmen ---------- */
    renderTeacher() {
      const el = this.teachEl; el.innerHTML = '';
      const circuits = [...PL.PRESETS.map(p => ({ id: p.id, name: p.name, data: p })), ...store.get('circuits', []).map(m => ({ id: m.id, name: m.data.name + ' (benim)', data: m.data }))];
      const pick = h('select', { id: 'teach-circuit', 'aria-label': 'Görev için devre seç' }, circuits.map(c => h('option', { value: c.id }, c.name)));
      const codeIn = h('textarea', { id: 'open-code', rows: 3, class: 'code-box', placeholder: 'PL1-… ile başlayan kodu buraya yapıştırın' });
      el.append(h('div', { class: 'page-head' }, h('div', null, h('h2', null, 'Öğretmen'), h('p', { class: 'muted' }, 'Kendi arıza görevlerinizi ve quizlerinizi hazırlayın, kodla öğrencilerinize gönderin. Hazırladıklarınız bu tarayıcıda saklanır.'))));
      el.append(h('div', { class: 'teach-grid' },
        h('section', { class: 'panel' }, h('h3', null, 'Arıza görevi hazırla'),
          h('p', { class: 'small' }, 'Bir devre seçin. Devrede kopuk tel, yanmış bobin ya da yapışık kontak gibi arızaları siz yerleştirin, belirtiyi yazın.'),
          pick, h('button', { class: 'btn primary', onclick: () => { const c = circuits.find(x => x.id === pick.value); root.Lab.openTeacher(c.data); } }, 'Devreyi aç ve arıza ekle')),
        h('section', { class: 'panel' }, h('h3', null, 'Quiz hazırla'),
          h('p', { class: 'small' }, 'Çoktan seçmeli sorular yazın. İsterseniz soruya canlı bir devre ekleyin: öğrenci cevaplamadan önce devreyi çalıştırabilir.'),
          h('button', { class: 'btn primary', onclick: () => this.quizEditor() }, 'Yeni quiz')),
        h('section', { class: 'panel' }, h('h3', null, 'Adım adım anlatım kaydet'),
          h('p', { class: 'small' }, 'Laboratuvarda bir devre açın, sağdaki “Anlatım” sekmesinde “Kayda başla”ya basın. Devreyi derste anlatır gibi çalıştırın: her hareket otomatik açıklamalı bir adım olur. Sonra metinleri düzenleyin ve kaydedin.'),
          h('button', { class: 'btn', onclick: () => root.App.go('lab') }, 'Laboratuvara git')),
        h('section', { class: 'panel' }, h('h3', null, 'Kod ile aç'),
          h('p', { class: 'small' }, 'Size gönderilen görev, quiz, devre ya da PLC programı kodunu yapıştırın.'),
          codeIn, h('button', { class: 'btn primary', onclick: () => this.openCode(codeIn.value) }, 'Aç'))));
      const tasks = store.get('tasks', []), quizzes = store.get('quizzes', []), circs = store.get('circuits', []);
      const row = (name, kindLbl, onOpen, onShare, onEdit, onDel) => h('li', null, h('span', { class: 'chip' }, kindLbl), h('span', { class: 'grow' }, name),
        onOpen && h('button', { class: 'linkbtn', onclick: onOpen }, 'aç'), onEdit && h('button', { class: 'linkbtn', onclick: onEdit }, 'düzenle'),
        onShare && h('button', { class: 'linkbtn', onclick: onShare }, 'paylaş'), h('button', { class: 'linkbtn danger', onclick: onDel }, 'sil'));
      const del = (key, id, name) => modal('Silinsin mi?', h('p', null, '“' + name + '” silinecek. Bu işlem geri alınamaz.'), [{ label: 'Vazgeç' }, { label: 'Sil', danger: true, on: () => { store.set(key, store.get(key, []).filter(x => x.id !== id)); this.renderTeacher(); this.renderTasks(); this.renderQuizList(); root.Lab.renderLib(); } }]);
      const list = h('ul', { class: 'mine' },
        tasks.map(t => row(t.title, 'görev', () => root.Lab.openTask(t), () => shareModal('Görevi paylaş', { kind: 'task', data: t }), () => {
          const c = PL.taskCircuit(t); root.Lab.openTeacher(c, { id: t.id, title: t.title, level: t.level, story: t.story, hint: t.hint, explain: t.explain });
          root.Lab.c.faults = c.faults; root.Lab.sim.build(); root.Lab.board.update(); root.Lab.renderDrawer();
        }, () => del('tasks', t.id, t.title))),
        quizzes.map(q => row(q.title, 'quiz', () => this.playQuiz(q), () => shareModal('Quizi paylaş', { kind: 'quiz', data: q }), () => this.quizEditor(q), () => del('quizzes', q.id, q.title))),
        circs.map(c => row(c.data.name, 'devre', () => root.Lab.open(JSON.parse(JSON.stringify(c.data)), { kind: 'lab' }), () => shareModal('Devreyi paylaş', { kind: 'circuit', data: c.data }), null, () => del('circuits', c.id, c.data.name))));
      el.append(h('section', { class: 'panel wide' }, h('h3', null, 'Hazırladıklarım'), (tasks.length + quizzes.length + circs.length) ? list : h('p', { class: 'muted small' }, 'Henüz kayıtlı görev, quiz ya da devre yok.')));
    },

    async openCode(code) {
      if (!code || !code.trim()) { toast('Önce bir kod yapıştırın.', 'bad'); return; }
      let obj;
      try { obj = await decode(code); } catch (e) { toast(e.message.includes('PanoLab') ? e.message : 'Kod çözülemedi. Kodun tamamını kopyaladığınızdan emin olun.', 'bad'); return; }
      this.importObj(obj);
    },
    importObj(obj) {
      const d = obj.data;
      if (obj.kind === 'task') {
        const list = store.get('tasks', []); const i = list.findIndex(x => x.id === d.id); i >= 0 ? (list[i] = d) : list.unshift(d); store.set('tasks', list);
        this.renderTasks(); this.renderTeacher(); root.Lab.openTask(d); toast('Görev açıldı ve görev listenize eklendi.', 'ok');
      } else if (obj.kind === 'quiz') {
        const list = store.get('quizzes', []); const i = list.findIndex(x => x.id === d.id); i >= 0 ? (list[i] = d) : list.unshift(d); store.set('quizzes', list);
        this.renderQuizList(); this.renderTeacher(); this.playQuiz(d);
      } else if (obj.kind === 'circuit') {
        d.id = d.id && d.id.startsWith('my-') ? d.id : 'my-' + uid(); d.mine = true;
        const list = store.get('circuits', []); const i = list.findIndex(x => x.id === d.id); const rec = { id: d.id, data: d, updated: Date.now() };
        i >= 0 ? (list[i] = rec) : list.unshift(rec); store.set('circuits', list);
        root.Lab.open(JSON.parse(JSON.stringify(d)), { kind: 'lab' }); this.renderTeacher(); toast('Devre açıldı ve Devrelerim’e eklendi.', 'ok');
      } else if (obj.kind === 'plc') {
        root.PLC.load(d); root.App.go('plc'); toast('PLC programı açıldı.', 'ok');
      } else toast('Bilinmeyen içerik türü.', 'bad');
    },

    quizEditor(existing) {
      root.App.go('teacher', true);
      const q = existing ? JSON.parse(JSON.stringify(existing)) : { id: 'my-' + uid(), title: 'Yeni quiz', author: '', questions: [{ q: '', opts: ['', '', '', ''], a: 0, ex: '', circuit: '' }] };
      const el = this.teachEl; el.innerHTML = '';
      const circuitOpts = PL.PRESETS.map(p => [p.id, p.name]);
      const render = () => {
        el.innerHTML = '';
        el.append(h('div', { class: 'page-head' }, h('button', { class: 'btn ghost small', onclick: () => this.renderTeacher() }, '← Öğretmen'), h('h2', null, 'Quiz düzenleyici')));
        const form = h('div', { class: 'qedit' },
          h('label', { class: 'field' }, h('span', null, 'Quiz adı'), h('input', { id: 'qe-title', value: q.title, oninput: e => (q.title = e.target.value) })),
          h('label', { class: 'field' }, h('span', null, 'Hazırlayan (isteğe bağlı)'), h('input', { id: 'qe-author', value: q.author || '', oninput: e => (q.author = e.target.value) })));
        q.questions.forEach((qq, i) => {
          form.append(h('fieldset', { class: 'qe-q' }, h('legend', null, 'Soru ' + (i + 1)),
            h('textarea', { id: 'qe-q' + i, rows: 2, placeholder: 'Soru metni', 'aria-label': 'Soru ' + (i + 1) + ' metni', oninput: e => (qq.q = e.target.value) }, qq.q),
            h('div', { class: 'qe-opts' }, qq.opts.map((o, k) => h('label', { class: 'qe-opt' },
              h('input', { type: 'radio', name: 'qe-a' + i, checked: qq.a === k, onchange: () => (qq.a = k), 'aria-label': 'Doğru cevap ' + 'ABCD'[k] }),
              h('span', { class: 'qletter' }, 'ABCD'[k]),
              h('input', { id: 'qe-o' + i + k, value: o, placeholder: 'Seçenek ' + 'ABCD'[k], oninput: e => (qq.opts[k] = e.target.value) })))),
            h('p', { class: 'small muted' }, 'Doğru cevabı soldaki daireden seçin.'),
            h('label', { class: 'field' }, h('span', null, 'Açıklama (cevaptan sonra gösterilir)'), h('input', { id: 'qe-ex' + i, value: qq.ex || '', oninput: e => (qq.ex = e.target.value) })),
            h('label', { class: 'field' }, h('span', null, 'Canlı devre (isteğe bağlı)'), h('select', { id: 'qe-c' + i, onchange: e => (qq.circuit = e.target.value) }, h('option', { value: '' }, 'Yok'), circuitOpts.map(([id, n]) => h('option', { value: id, selected: qq.circuit === id }, n)))),
            h('div', { class: 'row' },
              i > 0 ? h('button', { class: 'linkbtn', onclick: () => { q.questions.splice(i - 1, 0, q.questions.splice(i, 1)[0]); render(); } }, 'yukarı taşı') : null,
              h('button', { class: 'linkbtn danger', onclick: () => { q.questions.splice(i, 1); render(); } }, 'soruyu sil'))));
        });
        form.append(h('div', { class: 'row wrap' },
          h('button', { class: 'btn', onclick: () => { q.questions.push({ q: '', opts: ['', '', '', ''], a: 0, ex: '', circuit: '' }); render(); } }, '+ Soru ekle'),
          h('button', { class: 'btn primary', onclick: () => save() }, 'Kaydet'),
          h('button', { class: 'btn', onclick: () => { const v = clean(); if (v) this.playQuiz(v); } }, 'Dene'),
          h('button', { class: 'btn', onclick: () => { const v = clean(); if (v) { save(true); shareModal('Quizi paylaş', { kind: 'quiz', data: v }); } } }, 'Paylaşım kodu')));
        el.append(form);
      };
      const clean = () => {
        const v = JSON.parse(JSON.stringify(q));
        v.questions = v.questions.map(x => {
          const pairs = x.opts.map((o, k) => [o.trim(), k]).filter(p => p[0]);
          const a = pairs.findIndex(p => p[1] === x.a);
          return { q: x.q.trim(), opts: pairs.map(p => p[0]), a, ex: x.ex, circuit: x.circuit || undefined };
        }).filter(x => x.q && x.opts.length >= 2);
        if (!v.questions.length) { toast('En az bir soru ve iki seçenek yazın.', 'bad'); return null; }
        if (v.questions.some(x => x.a < 0)) { toast('Her soruda doğru cevap boş olmayan bir seçenek olmalı.', 'bad'); return null; }
        return v;
      };
      const save = quiet => {
        const v = clean(); if (!v) return;
        const list = store.get('quizzes', []); const i = list.findIndex(x => x.id === v.id); i >= 0 ? (list[i] = v) : list.unshift(v);
        store.set('quizzes', list); this.renderQuizList(); if (!quiet) toast('Quiz kaydedildi.', 'ok');
      };
      render();
    }
  };

  /* Quiz içinde küçük, sadece çalıştırılabilen devre */
  function MiniSim(host, c) {
    PL.normalize(c);
    const sim = new PL.Sim(c);
    const board = new PL.Board(host, { mode: 'run' });
    board.setCircuit(c, sim); board.setMode('run');
    let alive = true, last = performance.now();
    const loop = now => { if (!alive) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; sim.tick(dt); board.update(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    return { stop() { alive = false; } };
  }

  root.Views = Views;
})(window);
