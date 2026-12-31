// @ts-check
/**
 * Display conventions: plain catalog/settings names and raw reasoning-effort ids.
 */

/** Plain model display name: configured name first, then catalog name. */
export function plainModelName(entry, cap) {
	return entry?.name ?? cap?.name;
}

/** Raw effort id shown verbatim in every locale. */
export function rawEffortName(effortId) {
	return String(effortId);
}
