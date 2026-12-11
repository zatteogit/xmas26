/** Da rifare dopo ogni allineamento col gioco: da qui in poi «cambiato» vuol dire «diverso da adesso». */
async function snapshotMotions() {
  const page = await pageNamed('Scene e filmati'), all = await readMotions();
  await hiddenText(page, MOTION_BASE, JSON.stringify(all));
  return Object.keys(all).length;
}

