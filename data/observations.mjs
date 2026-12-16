// Historical UBA daily means use Berlin reporting dates, including DST.
const berlin=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'})
export const observationDate=stamp=>stamp?berlin.format(new Date(stamp)):null

export function stationSummaries(data) {
  return data.days.map((date,i)=>{
    const readings=data.stations.map(s=>s.pm[i]).filter(v=>v!=null)
    return {date,above:readings.filter(v=>v>50).length,total:readings.length}
  })
}
