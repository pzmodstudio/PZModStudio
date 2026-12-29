export interface LauncherReport {
  path: string;
  sha256: string;
  signature: 'valid' | 'unsigned' | 'invalid' | 'unknown';
  publisher: string | null;
  defender: 'skipped' | 'clear' | 'detected' | 'unknown';
  jars: number;
  dlls: number;
  flags: string[];
  partial: boolean;
  fingerprint: string;
  changed: boolean;
  trusted: boolean;
}

export function launcherReview(report: LauncherReport, scanRequested: boolean) {
  const allowed = Boolean(report.path && report.fingerprint && report.sha256)
    && ['valid', 'unsigned', 'unknown'].includes(report.signature)
    && (report.defender === 'clear' || (!scanRequested && report.defender === 'skipped'));
  const mayRemember = allowed && !report.partial;
  return { allowed, mayRemember, recognised: mayRemember && report.trusted && !report.changed };
}

export function launcherRequest(report: LauncherReport | null, path: string, confirmed: boolean, remember: boolean, scanRequested: boolean, guardianScope: string | null) {
  if (!confirmed || !report || report.path !== path) return null;
  const review = launcherReview(report, scanRequested);
  if (!review.allowed) return null;
  return { path, fingerprint: report.fingerprint, remember: review.mayRemember && remember, guardianScope };
}

export function launchError(error: unknown) {
  switch (error) {
    case 'changed':
    case 'blocked':
    case 'running':
    case 'invalid':
      return error;
    default:
      return 'unknown';
  }
}
