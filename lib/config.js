// Her endrer du navnet på workshopen og hvilke grupper deltakerne kan velge.
// Grupper som ikke finnes i listen, kan ikke velges ved innlogging.
// votesPerPerson er standard antall stemmer. Spørsmål kan ha eget antall i databasen (votes_per_person).

export const WORKSHOP = {
  title: 'Workshop AI Champions Lab',
  subtitle: 'Velg et spørsmål og legg inn gruppens svar. Verten ser svarene fortløpende.',
  groups: ['Gruppe 1', 'Gruppe 2'],
  votesPerPerson: 3,
};
