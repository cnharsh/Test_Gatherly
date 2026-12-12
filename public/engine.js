/* Gatherly consensus engine: shared by the browser and the server. */
(function (root) {
  'use strict';
  const EXP = ['Live music', 'DJ', 'Games', 'Karaoke', 'Magic show', 'Pool', 'Photo booth', 'Kids corner'];
  const pd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const fdt = s => s ? pd(s).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const rs = n => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const rid = () => Math.random().toString(36).slice(2, 10);
  const norm = s => String(s || '').trim().toLowerCase();

  /* Everything the dashboard and the AI need, worked out from the answers. */
  function stats(ev, list) {
    list = list || [];
    const n = list.length;
    const dates = (ev.dates || []).map(d => ({ d, who: list.filter(r => (r.avail || []).includes(d)) }))
      .sort((a, b) => b.who.length - a.who.length || a.d.localeCompare(b.d));
    const best = dates[0] && dates[0].who.length ? dates[0] : null;
    const pool = ev.mode === 'B' && best ? best.who : list;
    const missing = best ? list.filter(r => !best.who.includes(r)) : [];
    const lo = ev.budgetMin || 500, hi = Math.max(ev.budgetMax || lo, lo);
    const steps = [];
    for (let p = lo; p <= hi; p += 100) steps.push({ p, c: pool.filter(r => +r.comfort >= p).length, m: pool.filter(r => +r.max >= p).length });
    let rec = steps.length ? steps[0].p : 0;
    for (const s of steps) if (pool.length && s.c / pool.length >= 0.7) rec = s.p;
    let prem = null;
    for (const s of steps) if (s.p > rec && pool.length && s.m / pool.length >= 0.85) prem = s.p;
    const recShare = pct((steps.find(s => s.p === rec) || { c: 0 }).c, pool.length);
    const priced = pool.filter(r => +r.max && +r.max < rec);
    const head = pool.reduce((a, r) => ({ ad: a.ad + (+r.adults || 1), k: a.k + (+r.kids || 0) }), { ad: 0, k: 0 });
    const food = { veg: 0, nonveg: 0, either: 0 };
    list.forEach(r => { const f = food[r.food] != null ? r.food : 'either'; food[f]++; });
    const drinks = list.filter(r => r.drinks).length;
    const exp = EXP.map(e => ({ e, n: list.filter(r => (r.exp || []).includes(e)).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
    const opts = (ev.options || []).map(o => {
      const fav = list.filter(r => r.vote === o.id).length, ok = list.filter(r => (r.ok || []).includes(o.id)).length;
      return Object.assign({}, o, { fav, ok, score: ok + fav });
    }).sort((a, b) => b.score - a.score);
    const inv = ev.invitees || [];
    const names = new Set(list.map(r => norm(r.name)));
    const pending = inv.filter(x => !names.has(norm(x)));
    const rin = list.filter(r => r.rsvp === 'in'), rout = list.filter(r => r.rsvp === 'out');
    return { list, n, dates, best, pool, missing, steps, rec, recShare, prem, priced, head, food, drinks, exp, opts, inv, pending, rin, rout };
  }

  /* Up to three plans for the group to vote on (AI-led mode). */
  function shortlist(ev, st) {
    const fmt = ev.meal || 'Get-together';
    const lab = t => t.length ? fmt + ' with ' + t.join(' & ') : fmt;
    const top = st.exp.slice(0, 2).map(x => x.e), out = [];
    if (st.best) out.push({ id: rid(), label: lab(top), date: st.best.d, price: st.rec, venue: '' });
    if (st.dates[1] && st.dates[1].who.length) out.push({ id: rid(), label: lab(top), date: st.dates[1].d, price: st.rec, venue: '' });
    if (st.best && st.prem) out.push({ id: rid(), label: lab(st.exp.slice(0, 3).map(x => x.e)) + ' (upgraded)', date: st.best.d, price: st.prem, venue: '' });
    return out;
  }

  /* Money after the plan is locked: dues, collections, expenses and settle-up. */
  function money(ev, list) {
    const L = ev.locked || {}, price = +L.price || 0;
    const people = list.filter(r => r.rsvp === 'in').map(r => ({ id: r.id, name: r.name, adults: +r.adults || 1, due: price * (+r.adults || 1), paid: !!r.paid }));
    const due = people.reduce((a, p) => a + p.due, 0);
    const collected = people.filter(p => p.paid).reduce((a, p) => a + p.due, 0);
    const expenses = ev.expenses || [];
    const spent = expenses.reduce((a, x) => a + (+x.amount || 0), 0);
    const adults = people.reduce((a, p) => a + p.adults, 0);
    const balance = collected - spent;
    const perAdult = adults ? balance / adults : 0;
    return { price, people, due, collected, pending: due - collected, expenses, spent, balance, adults, perAdult };
  }

  /* Ready-to-send WhatsApp messages. */
  function messages(ev, st, link) {
    const dl = ev.deadline ? ' by ' + fdt(ev.deadline) : '';
    const top = st.opts.slice(0, 3);
    const planList = (top.length ? top : shortlist(ev, st)).map((o, i) => `${i + 1}) ${o.label}: ${fdt(o.date)}, ${rs(o.price)}/person${o.venue ? ', ' + o.venue : ''}`).join('\n');
    const fin = ev.locked || top[0] || (st.best ? { label: ev.meal, date: st.best.d, price: st.rec } : null);
    const m = money(ev, st.list);
    const unpaid = m.people.filter(p => !p.paid);
    return [
      { key: 'invite', title: 'Invite', text: `Hi all! ${ev.anchor || 'I'} here. We're finally planning ${ev.title}${ev.city ? ' in ' + ev.city : ''}. It takes a minute: tell us which dates work, your budget and what you'd enjoy${dl}.\n${link}` },
      { key: 'reminder', title: "Reminder to people who haven't replied", text: `Hi ${st.pending.slice(0, 8).join(', ') || 'all'}! ${st.n} of us have already replied for ${ev.title} and we're close to fixing the plan. Please add yours${dl}, it takes a minute:\n${link}` },
      { key: 'shortlist', title: 'Shortlist for voting', text: planList ? `Based on everyone's answers, here are the top plans for ${ev.title}:\n${planList}\nVote for your favourite and tick every plan you can make:\n${link}` : '' },
      { key: 'announcement', title: 'Announcement', text: fin ? `It's happening! ${ev.title} is on: ${fin.label || ''}, ${fdt(fin.date)}${fin.venue ? ' at ' + fin.venue : ''}, ${rs(fin.price)} per person. Tap to confirm you're in:\n${link}` : '' },
      { key: 'payment', title: 'Payment reminder', text: ev.status === 'locked' && unpaid.length ? `Hi ${unpaid.map(p => p.name).join(', ')}! To book ${ev.title} we need contributions in: ${rs(m.price)} per adult. Please send yours to ${ev.anchor || 'the organiser'} and reply here once done. Details:\n${link}` : '' }
    ].filter(x => x.text);
  }

  /* Rule-based coordinator: used when no AI key is set, and as the AI's fallback. */
  function coordinator(ev, st) {
    const risks = [];
    if (st.missing.length && st.best) risks.push(`${st.missing.map(r => r.name).join(', ')} can't make ${fdt(st.best.d)}.`);
    if (st.priced.length) risks.push(`${rs(st.rec)} is above the limit of ${st.priced.map(r => r.name).join(', ')}.`);
    if (st.pending.length) risks.push(`${st.pending.length} invitee${st.pending.length > 1 ? 's have' : ' has'} not replied: ${st.pending.slice(0, 6).join(', ')}${st.pending.length > 6 ? '…' : ''}.`);
    const veg = st.food.veg, kids = st.head.k;
    if (veg && st.food.nonveg) risks.push(`Mixed food: ${veg} vegetarian, ${st.food.nonveg} non-veg. Pick a venue with a strong veg menu.`);
    if (kids) risks.push(`${kids} children expected. Check the venue is family friendly.`);
    let summary, recommendation;
    if (ev.status === 'locked' && ev.locked) {
      summary = `The plan is locked: ${ev.locked.label} on ${fdt(ev.locked.date)} at ${rs(ev.locked.price)} per person. ${st.rin.length} confirmed, ${st.rout.length} can't make it.`;
      recommendation = st.rin.length < st.n ? `Nudge the ${st.n - st.rin.length} people who replied but haven't confirmed, then collect contributions.` : 'Everyone who replied has confirmed. Collect contributions and book the venue.';
    } else if (ev.mode === 'B' && st.best) {
      summary = `${st.n} of ${Math.max(st.inv.length, st.n)} have replied. ${fdt(st.best.d)} suits ${st.best.who.length} of them, and ${rs(st.rec)} per person is comfortable for ${st.recShare}% of those free that day.`;
      const fun = st.exp.slice(0, 2).map(x => x.e.toLowerCase()).join(' and ');
      recommendation = `${ev.meal || 'Meet'} on ${fdt(st.best.d)} at about ${rs(st.rec)} per person for roughly ${st.head.ad + st.head.k} people${fun ? ', with ' + fun : ''}. It has the most people free and stays within almost everyone's budget.`;
    } else if (st.opts.length) {
      const o = st.opts[0];
      summary = `${st.n} have replied. "${o.label}" on ${fdt(o.date)} leads: ${o.ok} can make it and ${o.fav} picked it as their favourite.`;
      recommendation = `Lock "${o.label}" once the remaining invitees reply, or by the reply-by date.`;
    } else {
      summary = st.n ? `${st.n} have replied so far.` : 'No one has replied yet.';
      recommendation = 'Share the link in your WhatsApp group and send a reminder in a day or two.';
    }
    return { summary, risks: risks.slice(0, 5), recommendation };
  }

  const E = { EXP, pd, fdt, rs, pct, rid, stats, shortlist, money, messages, coordinator };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.Engine = E;
})(this);
