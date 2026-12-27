const PROJECT_LABEL = 'com.docker.compose.project';

// Paused and restarting peers also rule out a fully stopped stack.
export function runningProjects(containers) {
  const projects = new Set();
  for (const container of containers || []) {
    const project = container.Labels?.[PROJECT_LABEL];
    if (project && ['running', 'paused', 'restarting'].includes(container.State)) projects.add(project);
  }
  return projects;
}

function unhealthy(container, inspect) {
  return container.Status?.includes('(unhealthy)') || inspect?.State?.Health?.Status === 'unhealthy';
}

// In a live project, restart: no alone cannot distinguish a completed task
// from a stopped long-running service. Compose marks one-off runs explicitly.
export function isIntentionallyStopped(container, inspect, liveProjects, disposableServices) {
  if (container.State !== 'exited') return false;
  const state = inspect?.State;
  if (state?.ExitCode !== 0 || state.OOMKilled || state.Restarting || state.Error || unhealthy(container, inspect)) return false;
  const project = container.Labels?.[PROJECT_LABEL];
  if (project && !liveProjects.has(project)) return true;
  if (inspect.HostConfig?.RestartPolicy?.Name !== 'no') return false;
  if (!project || ['True', 'true'].includes(container.Labels['com.docker.compose.oneoff'])) return true;

  // The dashboard operator must opt in the exact Compose project and service.
  // A name, a project-wide rule or a partial inspect cannot grant an exception.
  const service = container.Labels['com.docker.compose.service'];
  return state.Status === 'exited' && state.Running === false && state.Paused === false && state.Dead === false
    && state.OOMKilled === false && state.Restarting === false && state.Error === ''
    && typeof project === 'string' && /^[a-z0-9][a-z0-9_-]*$/.test(project)
    && typeof service === 'string' && /^[a-zA-Z0-9._-]+$/.test(service)
    && Array.isArray(disposableServices) && disposableServices.some((rule) =>
      rule?.project === project && rule.service === service && Object.keys(rule).length === 2);
}

export function containerStatus(container, inspect, liveProjects, disposableServices) {
  const name = container.Names?.[0]?.replace(/^\//, '') || container.Id.slice(0, 12);
  const restarts = inspect?.RestartCount ?? 0;
  const oomKilled = Boolean(inspect?.State?.OOMKilled);
  const restarting = Boolean(inspect?.State?.Restarting) || container.State === 'restarting';
  let detail = container.Status || container.State;
  if (isIntentionallyStopped(container, inspect, liveProjects, disposableServices)) {
    return { id: container.Id, name, kind: 'Container', up: true, stopped: true, detail: `Stopped · ${detail}` };
  }
  const sick = unhealthy(container, inspect);
  const up = container.State === 'running' && !sick && !restarting && !oomKilled && !inspect?.State?.Error;
  if (oomKilled) detail = `OOMKilled · ${detail}`;
  else if (restarting) detail = `Restarting · ${detail}`;
  else if (inspect?.State?.Error) detail = `Container error · ${detail}`;
  else if (sick && !detail.includes('(unhealthy)')) detail = `Unhealthy · ${detail}`;
  if (restarts > 0) detail += ` · ${restarts} restarts`;
  return { id: container.Id, name, kind: 'Container', up, detail };
}
