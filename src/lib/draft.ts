// Holds what someone typed on the gate while they confirm their email.
export type ApplicationDraft = {
  kind: 'apply';
  first_name: string; last_name: string; date_of_birth: string;
  route: 'school' | 'university'; institution_id: number; year_from: number; year_to: number;
  university_id: number | null; professor_name: string | null; named_members: string[];
};
export type KeyDraft = {
  kind: 'key';
  code: string; first_name: string; last_name: string; date_of_birth: string;
  school_id: number | null; school_year_from: number | null; school_year_to: number | null;
  university_id: number | null; university_year_from: number | null; university_year_to: number | null;
};
export type Draft = ApplicationDraft | KeyDraft | { kind: 'signin' };

let current: Draft | null = null;
export const setDraft = (d: Draft | null) => { current = d; };
export const getDraft = () => current;
