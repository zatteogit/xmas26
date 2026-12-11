// Solo per la build «demo»: i contenuti entrano nel bundle perché online non c'è un disco da leggere.
export default import.meta.glob('/content/**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
