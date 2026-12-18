// Intent and physical state are different. Commands own individual channels only
// until their contact frame; removing a job revokes its ability to write them.
function createResidentQueue(machine, notify) {
  const jobs = [],
    { s } = machine;
  const value = (i) => (i < Names.length ? s.dev[i] : s.curtains[i - Names.length]);
  const planned = (i) => {
    const job = jobs.find((j) => j.targets.has(i));
    return job ? job.targets.get(i) : value(i);
  };
  function snapshot(e) {
    e.after = [...s.dev];
    e.afterCurtains = [...s.curtains];
  }
  function finish(e, reason = '') {
    if (jobs.some((job) => job.event === e)) return;
    e.code = e.completed?.length ? 'done' : 'cancelled';
    e.msg =
      e.code === 'done'
        ? reason || e.partial
          ? '已完成部分操作，其余已取消。'
          : e.confirmation
        : reason || '已被后续操作替代。';
    e.steps.push([
      e.code === 'done' ? '已确认变更' : '未继续执行',
      e.completed?.join('；') || e.msg,
    ]);
    snapshot(e);
  }
  function supersede(ids, reason = '已按最新指令取消原操作。') {
    for (const job of [...jobs]) {
      let changed = false;
      for (const id of ids) if (job.targets.delete(id)) changed = true;
      if (!changed) continue;
      job.event.partial = true;
      if (job.targets.size) {
        if (!job.magic && !job.curtains) {
          const pending = [...job.targets.keys()];
          job.key = 'light' + pending[0];
          job.title = pending.map((i) => controlNames[i]).join('、');
        }
        continue;
      }
      jobs.splice(jobs.indexOf(job), 1);
      finish(job.event, reason);
    }
  }
  function apply(job, source = '动作到位') {
    if (jobs[0] !== job || job.event.role !== s.role) return false;
    const e = job.event;
    jobs.shift();
    const changes = [];
    for (const [i, v] of job.targets) {
      if (value(i) === v) continue;
      changes.push(`${controlNames[i]}：${valueText(i, value(i))} → ${valueText(i, v)}`);
      if (i < Names.length) s.dev[i] = v;
      else {
        s.curtains = [...s.curtains];
        s.curtains[i - Names.length] = v;
        e.movedCurtains.push(i - Names.length);
      }
    }
    (e.completed ||= []).push(...changes);
    e.steps.push([source, changes.join('；') || '已是目标状态']);
    snapshot(e);
    finish(e);
    notify();
    return true;
  }
  function enqueue({ ids, next, first, auth, text, append, globalAction, magic, op }) {
    const curtains = ids[0] >= Names.length;
    const group = curtains ? ids.length === curtainIds.length : !!globalAction;
    const desired = ids.filter((i) => next[i] !== value(i));
    const motion = desired.filter((i) => curtains || !next[i] || !value(i));
    if (s.fault && desired.length) return undefined; // normal failure path; don't drop earlier jobs
    const alreadyGrouped = jobs.some(
      (j) => j.magic && j.curtains === curtains && desired.every((id) => j.targets.has(id)),
    );
    if (
      desired.length &&
      (!group || (magic && alreadyGrouped)) &&
      ids.every((i) => planned(i) === next[i])
    ) {
      s.last = ids.length === 1 ? ids[0] : null;
      return append(text, 'same', '这项操作已在队列中。', [
        ['理解指令', first],
        ['无需重复排队', '保留原任务'],
      ]);
    }
    supersede(ids);
    if (!motion.length || (group && !magic)) return undefined;
    const e = append(text, 'queued', '已安排，等我走到位置再操作。', [
      ['理解指令', first],
      ['权限通过', auth],
      ['已排队', '实际状态尚未改变'],
    ]);
    s.last = ids.length === 1 ? ids[0] : null;
    const on = curtains ? !next[ids[0]] : !!next[ids[0]];
    const title = group
      ? `全屋${curtains ? '窗帘' : '灯光'}`
      : desired.map((i) => controlNames[i]).join('、');
    // A queued snapshot can also include earlier jobs. Only wait for our own tracks.
    e.movedCurtains = [];
    e.confirmation = group
      ? `已${on ? '打开' : '关闭'}${title}。`
      : `已完成：${formatState(next, desired)}。`;
    const parts = new Map();
    for (const i of desired) {
      // A slider that stays above zero does not need a visit to the wall.
      if (!group && !motion.includes(i)) {
        s.dev[i] = next[i];
        (e.completed ||= []).push(`${Names[i]} 调到 ${next[i]}%`);
        continue;
      }
      const key = group
        ? 'home'
        : curtains
          ? `curtain${i - Names.length}`
          : `light${zoneIds.findIndex((a) => a.includes(i))}`;
      let job = parts.get(key);
      if (!job) {
        job = {
          event: e,
          key: group ? 'home' : curtains ? key : `light${i}`,
          targets: new Map(),
          magic: group,
          curtains,
          on,
          title: group ? title : controlNames[i],
          action: group
            ? curtains
              ? on
                ? 'conductOpen'
                : 'conductClose'
              : 'spin'
            : curtains
              ? on
                ? 'pullOpen'
                : 'pullClose'
              : 'press',
        };
        parts.set(key, job);
        jobs.push(job);
      }
      job.targets.set(i, next[i]);
    }
    return e;
  }
  return {
    jobs,
    planned,
    enqueue,
    apply,
    has: (job) => jobs.includes(job),
    start(job) {
      if (!jobs.includes(job)) return;
      const e = job.event;
      e.code = 'running';
      e.msg = `正在准备${job.on ? '打开' : '关闭'}${job.title}。`;
      notify();
    },
    fail(job, message) {
      if (!jobs.includes(job)) return;
      jobs.splice(jobs.indexOf(job), 1);
      const e = job.event;
      finish(e, message);
      e.steps.push(['安全停止', message]);
      if (!jobs.some((j) => j.event === e)) {
        e.code = 'failed';
        e.msg = message;
      }
      notify();
    },
    cancel(reason) {
      supersede([...lightIds, ...curtainIds], reason);
    },
    flush() {
      while (jobs.length) apply(jobs[0], '切换为立即执行');
    },
  };
}
