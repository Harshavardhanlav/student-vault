export const VIVA_SUBJECTS = Object.freeze(["flutter", "adsa", "dwdm", "fsd"]);

export function isVivaSubject(subject) {
  return VIVA_SUBJECTS.includes(subject);
}
