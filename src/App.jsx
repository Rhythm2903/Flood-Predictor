import React, { useState, useCallback, useEffect, useRef } from 'react'

const ZONES = [
  { name: 'Houston, TX',     type: 'Lowland Flooding', lat: 29.7604, lon: -95.3698, state: 'TX' },
  { name: 'New Orleans, LA', type: 'Coastal / Levee',  lat: 29.9511, lon: -90.0715, state: 'LA' },
  { name: 'Miami, FL',       type: 'Tidal / Flash',    lat: 25.7617, lon: -80.1918, state: 'FL' },
  { name: 'Sacramento, CA',  type: 'River Basin',      lat: 38.5816, lon: -121.4944, state: 'CA' },
  { name: 'Phoenix, AZ',     type: 'Flash / Arroyo',   lat: 33.4484, lon: -112.0740, state: 'AZ' },
  { name: 'Baton Rouge, LA', type: 'River Overflow',   lat: 30.4515, lon: -91.1871, state: 'LA' },
]

const CHECKLISTS = {
  High:     ['Move valuables and documents to upper floors','Prepare emergency go-bag (3-day supply)','Identify nearest evacuation route','Monitor local emergency alerts','Avoid driving through flooded roads','Turn off utilities if instructed'],
  Moderate: ['Review your local evacuation plan','Check sump pumps and drainage','Avoid parking near flood-prone areas','Keep emergency kit accessible','Stay tuned to weather updates'],
  Low:      ['No immediate action required','Note your nearest high ground','Ensure gutters and drains are clear','Bookmark local emergency services'],
}

// lat/lon → SVG coords (viewBox 0 0 900 560)
function latLonToSVG(lat, lon) {
  const x = ((lon + 130) / 65) * 900
  const y = ((55 - lat) / 35) * 560
  return { x: Math.round(x), y: Math.round(y) }
}

const ZONE_SVG = ZONES.map(z => ({ ...z, ...latLonToSVG(z.lat, z.lon) }))

async function fetchFloodData(lat, lon) {
  const floodUrl   = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&forecast_days=7`
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=precipitation_sum,precipitation_probability_max&hourly=soil_moisture_0_to_7cm&timezone=auto&forecast_days=7`
  const [fr, wr] = await Promise.all([
    fetch(floodUrl).then(r => { if (!r.ok) throw new Error('Flood API unavailable'); return r.json() }),
    fetch(weatherUrl).then(r => { if (!r.ok) throw new Error('Weather API unavailable'); return r.json() }),
  ])
  const dis  = (fr.daily?.river_discharge               || []).map(x => x ?? 0)
  const pre  = (wr.daily?.precipitation_sum             || []).map(x => x ?? 0)
  const moi  = (wr.hourly?.soil_moisture_0_to_7cm       || []).map(x => x ?? 0)
  const prob = (wr.daily?.precipitation_probability_max || []).map(x => x ?? 0)
  const dates = wr.daily?.time || []
  const peakD = Math.max(...dis, 0)
  const precip = pre[0] ?? 0
  const moist  = moi[0] ?? 0
  const weekP  = pre.reduce((a,b)=>a+b,0)
  const peakP  = Math.max(...pre, 0)
  const avgP   = prob.length ? prob.reduce((a,b)=>a+b,0)/prob.length : 0
  const riskScore = (precip*0.4)+(moist*100*0.3)+(peakD*0.3)
  let riskLevel='Low', flood=false
  if (riskScore>45||precip>50||peakD>12){riskLevel='High';flood=true}
  else if(riskScore>25||peakD>6||precip>25){riskLevel='Moderate'}
  const trend = dis.length>3&&dis[3]>dis[0]
  const highD = dis.filter(v=>v>12).length
  return {
    metrics:    {peakD:+peakD.toFixed(2),precip:+precip.toFixed(2),moist:+moist.toFixed(3),weekP:+weekP.toFixed(1),peakP:+peakP.toFixed(1),avgP:+avgP.toFixed(0)},
    prediction: {flood,riskLevel,riskScore:+riskScore.toFixed(2)},
    forecast:   {dis,pre,prob,dates,trend,highD},
  }
}

function riskColors(rl) {
  return {
    color:  {High:'#e53e3e',Moderate:'#d97706',Low:'#059669'}[rl] || '#059669',
    light:  {High:'#fff5f5',Moderate:'#fffbeb',Low:'#ecfdf5'}[rl] || '#ecfdf5',
    border: {High:'#feb2b2',Moderate:'#fcd34d',Low:'#6ee7b7'}[rl] || '#6ee7b7',
    dot:    {High:'#fc8181',Moderate:'#f6ad55',Low:'#34d399'}[rl] || '#34d399',
  }
}

function computeRisk(precip, moist, discharge) {
  const riskScore=(precip*0.4)+(moist*100*0.3)+(discharge*0.3)
  let riskLevel='Low',flood=false
  if(riskScore>45||precip>50||discharge>12){riskLevel='High';flood=true}
  else if(riskScore>25||discharge>6||precip>25){riskLevel='Moderate'}
  return {riskScore:+riskScore.toFixed(2),riskLevel,flood}
}

function generateInsights(data, locationName) {
  const {metrics:{peakD,precip,moist,weekP,peakP,avgP},prediction:{riskLevel,riskScore,flood},forecast:{trend,highD}}=data
  const summaryMap={
    High:`${locationName} is under HIGH flood risk. Composite score of ${riskScore} exceeds the 45-point danger threshold${flood?', and a flood event is actively predicted':''}.`,
    Moderate:`${locationName} shows MODERATE flood risk with a composite score of ${riskScore}. Conditions are elevated and warrant close monitoring.`,
    Low:`${locationName} is currently at LOW flood risk. Composite score of ${riskScore} is within safe parameters — no flood event predicted.`,
  }
  return [
    {severity:riskLevel==='High'?'danger':riskLevel==='Moderate'?'warn':'ok',title:'Situation Summary',text:summaryMap[riskLevel]},
    {severity:peakD>12?'danger':peakD>6?'warn':'ok',title:'Primary Risk Drivers',text:`Dominant factors: precipitation ${precip} mm today, peak discharge ${peakD} m³/s. Weekly total rainfall ${weekP} mm, peak single day ${peakP} mm.`},
    {severity:trend?'warn':'ok',title:'7-Day Discharge Trend',text:trend?`River discharge is trending upward — ${highD} day(s) may exceed the 12 m³/s critical level. Rain probability averages ${avgP}% across the week.`:`River discharge appears stable or declining. Average rain probability is ${avgP}%. Conditions may ease if this trend holds.`},
  ]
}

// ─── Components ───────────────────────────────────────────────────────────────

function MetricCard({ value, unit, label, icon }) {
  return (
    <div style={{background:'#fff',border:'1px solid #e5e7eb',borderRadius:14,padding:'1rem 1.1rem',textAlign:'center',flex:1,minWidth:0}}>
      <div style={{fontSize:18,marginBottom:4}}>{icon}</div>
      <div style={{fontFamily:'Sora,sans-serif',fontSize:22,fontWeight:700,color:'#1e293b',lineHeight:1}}>{value}</div>
      <div style={{fontSize:10,color:'#94a3b8',fontWeight:600,letterSpacing:'0.08em',marginTop:2}}>{unit}</div>
      <div style={{fontSize:11,color:'#64748b',marginTop:4,lineHeight:1.3}}>{label}</div>
    </div>
  )
}

function ForecastBars({ dischargeSeries, dates }) {
  const maxVal = Math.max(...dischargeSeries, 1)
  const shortDates = dates.map(d => d ? d.slice(5) : '')
  return (
    <div style={{display:'flex',gap:6,alignItems:'flex-end',height:100,padding:'0 2px'}}>
      {dischargeSeries.slice(0,7).map((v,i)=>{
        const val=+(v??0)
        const h=Math.max((val/maxVal)*75,4)
        const color=val>12?'#ef4444':val>6?'#f59e0b':'#10b981'
        const lightColor=val>12?'#fee2e2':val>6?'#fef3c7':'#d1fae5'
        return(
          <div key={i} style={{flex:1,display:'flex',flexDirection:'column',alignItems:'center',gap:2,height:'100%',justifyContent:'flex-end'}}>
            <span style={{fontFamily:'Sora,monospace',fontSize:8,color:'#64748b',fontWeight:600}}>{val.toFixed(1)}</span>
            <div style={{width:'100%',height:h,background:color,borderRadius:'4px 4px 0 0',position:'relative',overflow:'hidden'}}>
              <div style={{position:'absolute',top:0,left:0,right:0,height:'30%',background:'rgba(255,255,255,0.25)',borderRadius:'4px 4px 0 0'}}/>
            </div>
            <span style={{fontFamily:'Sora,monospace',fontSize:8,color:'#94a3b8'}}>{shortDates[i]||`D${i+1}`}</span>
          </div>
        )
      })}
    </div>
  )
}

function InsightBlock({ severity, title, text }) {
  const colorMap={danger:'#dc2626',warn:'#d97706',ok:'#059669'}
  const bgMap   ={danger:'#fef2f2',warn:'#fffbeb',ok:'#f0fdf4'}
  const iconMap ={danger:'🌊',warn:'⚠️',ok:'✅'}
  return (
    <div style={{borderLeft:`3px solid ${colorMap[severity]}`,background:bgMap[severity],borderRadius:'0 10px 10px 0',padding:'10px 14px',marginBottom:8}}>
      <div style={{fontWeight:700,fontSize:12,color:colorMap[severity],marginBottom:3,display:'flex',alignItems:'center',gap:6}}>
        <span>{iconMap[severity]}</span>{title}
      </div>
      <div style={{fontSize:12,lineHeight:1.7,color:'#374151'}}>{text}</div>
    </div>
  )
}

function ExplainabilityPanel({ metrics, riskScore }) {
  const {peakD,precip,moist}=metrics
  const total=Math.max(riskScore,0.01)
  const pPct=Math.round((precip*0.4/total)*100)
  const mPct=Math.round((moist*100*0.3/total)*100)
  const dPct=Math.round((peakD*0.3/total)*100)
  const rows=[
    {label:'🌧 Precipitation',pct:pPct,color:'#3b82f6',desc:`${precip} mm today (weight 40%)`},
    {label:'🌱 Soil Moisture',pct:mPct,color:'#f59e0b',desc:`${moist} index (weight 30%)`},
    {label:'🏞 River Discharge',pct:dPct,color:'#ef4444',desc:`${peakD} m³/s peak (weight 30%)`},
  ]
  return (
    <div style={{background:'#f8fafc',borderRadius:12,padding:'1rem 1.1rem',marginBottom:0}}>
      <div style={{fontWeight:700,fontSize:12,color:'#475569',marginBottom:10,letterSpacing:'0.04em'}}>Risk Factor Breakdown</div>
      {rows.map(r=>(
        <div key={r.label} style={{marginBottom:10}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:4}}>
            <span style={{fontSize:12,fontWeight:600,color:'#374151'}}>{r.label}</span>
            <div style={{display:'flex',alignItems:'center',gap:8}}>
              <span style={{fontSize:10,color:'#94a3b8'}}>{r.desc}</span>
              <span style={{fontSize:13,fontWeight:700,color:r.color,minWidth:36,textAlign:'right'}}>{r.pct}%</span>
            </div>
          </div>
          <div style={{height:8,background:'#e2e8f0',borderRadius:6,overflow:'hidden'}}>
            <div style={{width:`${r.pct}%`,height:'100%',background:r.color,borderRadius:6,transition:'width 1s ease'}}/>
          </div>
        </div>
      ))}
      <div style={{fontSize:10,color:'#94a3b8',marginTop:4}}>Composite score: {riskScore} / 70</div>
    </div>
  )
}

function Checklist({ items, riskLevel }) {
  const [checked, setChecked] = useState([])
  const toggle = i => setChecked(prev=>prev.includes(i)?prev.filter(x=>x!==i):[...prev,i])
  const done = checked.length
  const total = items.length
  return (
    <div>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
        <div style={{fontWeight:700,fontSize:12,color:'#475569'}}>📋 Recommended Actions</div>
        <div style={{fontSize:11,color:'#94a3b8'}}>{done}/{total} complete</div>
      </div>
      <div style={{height:4,background:'#e2e8f0',borderRadius:3,overflow:'hidden',marginBottom:12}}>
        <div style={{width:`${(done/total)*100}%`,height:'100%',background:'#10b981',borderRadius:3,transition:'width 0.4s'}}/>
      </div>
      {items.map((item,i)=>(
        <div key={i} onClick={()=>toggle(i)} style={{display:'flex',alignItems:'flex-start',gap:10,padding:'7px 0',cursor:'pointer',borderBottom:'1px solid #f1f5f9'}}>
          <div style={{width:18,height:18,border:`2px solid ${checked.includes(i)?'#10b981':'#cbd5e1'}`,borderRadius:5,flexShrink:0,marginTop:1,display:'flex',alignItems:'center',justifyContent:'center',background:checked.includes(i)?'#10b981':'#fff',transition:'all 0.2s'}}>
            {checked.includes(i)&&<span style={{color:'#fff',fontSize:11,fontWeight:700}}>✓</span>}
          </div>
          <span style={{fontSize:13,color:checked.includes(i)?'#94a3b8':'#374151',textDecoration:checked.includes(i)?'line-through':'none',transition:'all 0.2s',lineHeight:1.4}}>{item}</span>
        </div>
      ))}
    </div>
  )
}

function ResultPanel({ data, locationName }) {
  const {metrics,prediction,forecast}=data
  const {color,light,border,dot}=riskColors(prediction.riskLevel)
  const scorePercent=Math.min((prediction.riskScore/70)*100,100)
  const insights=generateInsights(data,locationName)
  const checklist=CHECKLISTS[prediction.riskLevel]
  return (
    <div style={{background:'#fff',border:'1px solid #e5e7eb',borderRadius:16,overflow:'hidden',animation:'slideUp 0.4s ease',boxShadow:'0 4px 24px rgba(0,0,0,0.06)'}}>
      {/* Header */}
      <div style={{background:light,borderBottom:`1px solid ${border}`,padding:'1rem 1.25rem',display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
        <div style={{display:'flex',alignItems:'center',gap:8}}>
          <div style={{width:10,height:10,borderRadius:'50%',background:dot,boxShadow:`0 0 0 3px ${border}`}}/>
          <span style={{fontWeight:800,fontSize:15,color:color}}>{prediction.riskLevel.toUpperCase()} RISK</span>
        </div>
        <span style={{fontSize:13,color:'#64748b',fontWeight:500}}>{locationName}</span>
        <div style={{marginLeft:'auto',display:'flex',alignItems:'center',gap:6,background:prediction.flood?'#fee2e2':'#ecfdf5',border:`1px solid ${prediction.flood?'#fca5a5':'#6ee7b7'}`,borderRadius:20,padding:'4px 12px'}}>
          <span style={{fontSize:13,fontWeight:700,color:prediction.flood?'#dc2626':'#059669'}}>
            {prediction.flood?'⚠ Flood Predicted':'✓ No Flood'}
          </span>
        </div>
      </div>

      <div style={{padding:'1.25rem'}}>
        {/* Metrics */}
        <div style={{display:'flex',gap:10,marginBottom:'1.25rem'}}>
          <MetricCard value={metrics.peakD}  unit="m³/s"  label="Peak River Discharge" icon="🏞" />
          <MetricCard value={metrics.precip} unit="mm"    label="Today's Precipitation" icon="🌧" />
          <MetricCard value={metrics.moist}  unit="index" label="Soil Saturation"        icon="🌱" />
        </div>

        {/* Score bar */}
        <div style={{background:'#f8fafc',borderRadius:12,padding:'0.9rem 1rem',marginBottom:'1.25rem'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
            <span style={{fontSize:12,fontWeight:600,color:'#475569'}}>Composite Risk Score</span>
            <span style={{fontFamily:'Sora,monospace',fontSize:14,fontWeight:800,color}}>{prediction.riskScore} <span style={{color:'#94a3b8',fontWeight:400,fontSize:12}}>/ 70</span></span>
          </div>
          <div style={{height:10,background:'#e2e8f0',borderRadius:6,overflow:'hidden'}}>
            <div style={{height:'100%',width:`${scorePercent}%`,background:color,borderRadius:6,transition:'width 1s ease',position:'relative'}}>
              <div style={{position:'absolute',top:0,left:0,right:0,height:'40%',background:'rgba(255,255,255,0.3)',borderRadius:6}}/>
            </div>
          </div>
          <div style={{display:'flex',justifyContent:'space-between',marginTop:5}}>
            <span style={{fontSize:10,color:'#10b981',fontWeight:600}}>Safe</span>
            <span style={{fontSize:10,color:'#f59e0b',fontWeight:600}}>Moderate</span>
            <span style={{fontSize:10,color:'#ef4444',fontWeight:600}}>High Risk</span>
          </div>
        </div>

        {/* Forecast */}
        <div style={{background:'#f8fafc',borderRadius:12,padding:'1rem',marginBottom:'1.25rem'}}>
          <div style={{fontWeight:700,fontSize:12,color:'#475569',marginBottom:10,display:'flex',alignItems:'center',gap:6}}>
            📈 7-Day River Discharge Forecast
            <span style={{fontSize:10,color:'#94a3b8',fontWeight:400,marginLeft:4}}>(m³/s)</span>
          </div>
          <ForecastBars dischargeSeries={forecast.dis} dates={forecast.dates} />
          <div style={{display:'flex',gap:12,marginTop:10}}>
            {[{c:'#10b981',l:'Normal (≤6)'},{c:'#f59e0b',l:'Elevated (6–12)'},{c:'#ef4444',l:'Critical (>12)'}].map(({c,l})=>(
              <span key={l} style={{display:'flex',alignItems:'center',gap:4,fontSize:10,color:'#64748b'}}>
                <span style={{width:10,height:10,borderRadius:2,background:c,display:'inline-block'}}/>
                {l}
              </span>
            ))}
          </div>
        </div>

        {/* Explainability */}
        <div style={{marginBottom:'1.25rem'}}>
          <ExplainabilityPanel metrics={metrics} riskScore={prediction.riskScore} />
        </div>

        {/* Insights */}
        <div style={{marginBottom:'1.25rem'}}>
          <div style={{fontWeight:700,fontSize:12,color:'#475569',marginBottom:8}}>🤖 AI Analysis</div>
          {insights.map((ins,i)=><InsightBlock key={i} {...ins}/>)}
        </div>

        {/* Checklist */}
        <Checklist items={checklist} riskLevel={prediction.riskLevel}/>
      </div>
    </div>
  )
}

// ─── Map Tab ──────────────────────────────────────────────────────────────────

// Approx SVG pixel positions for the 6 zones on a 900×560 viewBox US map
const ZONE_SVG_POS = [
  { x: 420, y: 430 }, // Houston, TX
  { x: 490, y: 435 }, // New Orleans, LA
  { x: 620, y: 460 }, // Miami, FL
  { x: 95,  y: 235 }, // Sacramento, CA
  { x: 165, y: 310 }, // Phoenix, AZ
  { x: 470, y: 430 }, // Baton Rouge, LA
]

// Simplified US continental outline as SVG path
const US_PATH = `M 85 120 L 78 155 L 72 185 L 68 220 L 65 245 L 70 270 L 78 290 L 85 308 L 90 325 L 98 340 L 110 355 L 125 368 L 140 375 L 148 385 L 152 395 L 148 405 L 155 415 L 168 420 L 180 425 L 195 430 L 210 432 L 225 435 L 240 438 L 255 440 L 270 442 L 285 440 L 300 442 L 315 445 L 330 450 L 345 455 L 360 460 L 375 462 L 390 465 L 405 468 L 420 472 L 435 475 L 450 478 L 465 480 L 480 478 L 495 475 L 510 472 L 525 468 L 538 460 L 548 450 L 555 440 L 558 428 L 562 420 L 570 415 L 580 412 L 592 408 L 600 400 L 605 390 L 608 378 L 610 365 L 612 350 L 615 338 L 618 325 L 622 312 L 626 298 L 630 285 L 635 272 L 638 258 L 640 244 L 638 228 L 632 215 L 626 202 L 618 188 L 608 175 L 596 163 L 580 152 L 562 142 L 542 133 L 520 126 L 498 120 L 474 115 L 450 112 L 426 110 L 402 109 L 378 109 L 354 110 L 330 112 L 306 114 L 282 115 L 258 116 L 234 117 L 212 118 L 192 119 L 172 120 L 152 121 L 132 121 L 112 120 Z`

const ALASKA_PATH = `M 30 490 L 35 480 L 42 472 L 50 468 L 60 465 L 72 463 L 85 462 L 98 463 L 110 465 L 120 470 L 128 476 L 132 484 L 130 492 L 122 498 L 112 502 L 100 504 L 88 503 L 76 500 L 65 496 L 52 494 L 40 493 Z`

const HAWAII_PATH = `M 155 500 L 162 496 L 170 494 L 178 494 L 184 497 L 188 503 L 185 509 L 178 512 L 170 512 L 162 509 L 156 504 Z`

function MapTab() {
  const [mapResult,  setMapResult]  = useState(null)
  const [mapName,    setMapName]    = useState('')
  const [mapLoading, setMapLoading] = useState(false)
  const [mapError,   setMapError]   = useState('')
  const [dotRisks,   setDotRisks]   = useState({})
  const [hoveredZone,setHoveredZone]= useState(null)
  const [clickMarker,setClickMarker]= useState(null)
  const [tooltip,    setTooltip]    = useState(null)
  const svgRef = useRef(null)

  const runMapPredict = async (lat, lon, name, zoneIdx=null) => {
    setMapError(''); setMapResult(null); setMapLoading(true)
    try {
      const data = await fetchFloodData(lat, lon)
      setMapResult(data); setMapName(name)
      if(zoneIdx!==null) setDotRisks(prev=>({...prev,[zoneIdx]:data.prediction.riskLevel}))
    } catch(e) { setMapError(e.message||'Failed to fetch data') }
    setMapLoading(false)
  }

  const handleSVGClick = (e) => {
    const svg = svgRef.current
    if(!svg) return
    const pt = svg.createSVGPoint()
    pt.x = e.clientX; pt.y = e.clientY
    const svgP = pt.matrixTransform(svg.getScreenCTM().inverse())
    // Convert SVG coords back to lat/lon (900×560 viewBox, lon -130 to -65, lat 24 to 50)
    const lon = ((svgP.x / 900) * 65) - 130
    const lat = 55 - ((svgP.y / 560) * 35)
    if(lat<24||lat>50||lon<-130||lon>-65) return
    setClickMarker({x:svgP.x, y:svgP.y})
    runMapPredict(+lat.toFixed(4), +lon.toFixed(4), `${lat.toFixed(2)}°N, ${Math.abs(lon).toFixed(2)}°W`)
  }

  return (
    <div>
      {/* Map legend / how to use */}
      <div style={{background:'#eff6ff',border:'1px solid #bfdbfe',borderRadius:12,padding:'0.75rem 1rem',marginBottom:12,display:'flex',gap:12,flexWrap:'wrap',alignItems:'center'}}>
        <span style={{fontSize:12,fontWeight:600,color:'#1d4ed8'}}>📍 How to use this map:</span>
        <span style={{fontSize:12,color:'#3b82f6'}}>Click any colored dot to check a preset flood zone → or click anywhere on the map to analyze custom coordinates.</span>
      </div>

      <div style={{background:'#fff',border:'1px solid #e5e7eb',borderRadius:16,overflow:'hidden',marginBottom:'1rem',boxShadow:'0 2px 12px rgba(0,0,0,0.06)'}}>
        {/* Map header */}
        <div style={{padding:'0.8rem 1.25rem',borderBottom:'1px solid #f1f5f9',display:'flex',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',gap:8}}>
          <div style={{fontWeight:700,fontSize:13,color:'#374151'}}>🗺 Continental United States — Flood Risk Map</div>
          <div style={{display:'flex',gap:12}}>
            {[{c:'#10b981',l:'Low'},{c:'#f59e0b',l:'Moderate'},{c:'#ef4444',l:'High'},{c:'#3b82f6',l:'Not checked'}].map(({c,l})=>(
              <span key={l} style={{display:'flex',alignItems:'center',gap:4,fontSize:11,color:'#64748b',fontWeight:500}}>
                <span style={{width:10,height:10,borderRadius:'50%',background:c,display:'inline-block',boxShadow:`0 0 0 2px ${c}33`}}/>
                {l}
              </span>
            ))}
          </div>
        </div>

        {/* SVG Map */}
        <div style={{position:'relative',background:'#f0f9ff',cursor:'crosshair'}}>
          <svg
            ref={svgRef}
            viewBox="0 0 900 560"
            style={{width:'100%',display:'block'}}
            onClick={handleSVGClick}
          >
            {/* Ocean background */}
            <rect width="900" height="560" fill="#dbeafe" opacity="0.5"/>
            
            {/* Grid lines */}
            {[0,1,2,3,4,5,6,7,8].map(i=>(
              <line key={`v${i}`} x1={i*112} y1={0} x2={i*112} y2={560} stroke="#bfdbfe" strokeWidth="0.5"/>
            ))}
            {[0,1,2,3,4,5,6,7].map(i=>(
              <line key={`h${i}`} x1={0} y1={i*70} x2={900} y2={i*70} stroke="#bfdbfe" strokeWidth="0.5"/>
            ))}

            {/* US land mass — simplified polygon */}
            <path d={US_PATH} fill="#e0f2fe" stroke="#93c5fd" strokeWidth="1.5"/>
            
            {/* State boundary hints — a few major ones */}
            <line x1="500" y1="130" x2="500" y2="470" stroke="#bfdbfe" strokeWidth="0.8" strokeDasharray="4,4"/>
            <line x1="350" y1="130" x2="350" y2="460" stroke="#bfdbfe" strokeWidth="0.8" strokeDasharray="4,4"/>
            <line x1="200" y1="200" x2="200" y2="460" stroke="#bfdbfe" strokeWidth="0.8" strokeDasharray="4,4"/>
            <line x1="85" y1="300" x2="640" y2="300" stroke="#bfdbfe" strokeWidth="0.8" strokeDasharray="4,4"/>
            <line x1="85" y1="380" x2="640" y2="380" stroke="#bfdbfe" strokeWidth="0.8" strokeDasharray="4,4"/>

            {/* State labels */}
            {[
              {x:95,y:275,l:'CA'},{x:170,y:335,l:'AZ'},{x:245,y:315,l:'NM'},{x:310,y:285,l:'CO'},
              {x:420,y:260,l:'KS'},{x:490,y:265,l:'MO'},{x:415,y:340,l:'TX'},{x:490,y:390,l:'LA'},
              {x:560,y:290,l:'TN'},{x:600,y:340,l:'GA'},{x:620,y:390,l:'FL'},{x:350,y:200,l:'NE'},
              {x:210,y:185,l:'WY'},{x:310,y:185,l:'SD'},{x:410,y:185,l:'MN'},{x:490,y:200,l:'WI'},
              {x:560,y:215,l:'MI'},{x:580,y:265,l:'OH'},{x:545,y:250,l:'IN'},{x:540,y:310,l:'KY'},
            ].map(({x,y,l})=>(
              <text key={l} x={x} y={y} fontSize="11" fill="#93c5fd" textAnchor="middle" fontWeight="600" fontFamily="sans-serif">{l}</text>
            ))}

            {/* Alaska inset */}
            <rect x="20" y="455" width="125" height="75" rx="6" fill="#dbeafe" stroke="#93c5fd" strokeWidth="1"/>
            <path d={ALASKA_PATH} fill="#bfdbfe" stroke="#93c5fd" strokeWidth="1"/>
            <text x="82" y="545" fontSize="9" fill="#64748b" textAnchor="middle" fontFamily="sans-serif">Alaska</text>

            {/* Hawaii inset */}
            <rect x="140" y="475" width="75" height="50" rx="6" fill="#dbeafe" stroke="#93c5fd" strokeWidth="1"/>
            <path d={HAWAII_PATH} fill="#bfdbfe" stroke="#93c5fd" strokeWidth="1"/>
            <text x="172" y="538" fontSize="9" fill="#64748b" textAnchor="middle" fontFamily="sans-serif">Hawaii</text>

            {/* Compass rose */}
            <g transform="translate(845,50)">
              <circle cx="0" cy="0" r="18" fill="white" stroke="#93c5fd" strokeWidth="1"/>
              <text x="0" y="-5" fontSize="9" fill="#3b82f6" textAnchor="middle" fontWeight="bold" fontFamily="sans-serif">N</text>
              <line x1="0" y1="-14" x2="0" y2="14" stroke="#93c5fd" strokeWidth="1"/>
              <line x1="-14" y1="0" x2="14" y2="0" stroke="#93c5fd" strokeWidth="1"/>
              <text x="0" y="18" fontSize="7" fill="#94a3b8" textAnchor="middle" fontFamily="sans-serif">S</text>
              <text x="14" y="3" fontSize="7" fill="#94a3b8" textAnchor="start" fontFamily="sans-serif">E</text>
              <text x="-14" y="3" fontSize="7" fill="#94a3b8" textAnchor="end" fontFamily="sans-serif">W</text>
            </g>

            {/* Lat/Lon axis labels */}
            <text x="95" y="15" fontSize="9" fill="#93c5fd" textAnchor="middle" fontFamily="monospace">130°W</text>
            <text x="350" y="15" fontSize="9" fill="#93c5fd" textAnchor="middle" fontFamily="monospace">97°W</text>
            <text x="640" y="15" fontSize="9" fill="#93c5fd" textAnchor="middle" fontFamily="monospace">65°W</text>
            <text x="8" y="130" fontSize="8" fill="#93c5fd" textAnchor="middle" fontFamily="monospace" transform="rotate(-90,8,130)">50°N</text>
            <text x="8" y="300" fontSize="8" fill="#93c5fd" textAnchor="middle" fontFamily="monospace" transform="rotate(-90,8,300)">37°N</text>
            <text x="8" y="460" fontSize="8" fill="#93c5fd" textAnchor="middle" fontFamily="monospace" transform="rotate(-90,8,460)">24°N</text>

            {/* Click marker */}
            {clickMarker && (
              <g>
                <circle cx={clickMarker.x} cy={clickMarker.y} r="18" fill="#f59e0b" opacity="0.15"/>
                <circle cx={clickMarker.x} cy={clickMarker.y} r="6" fill="#f59e0b" stroke="white" strokeWidth="2"/>
                <line x1={clickMarker.x-12} y1={clickMarker.y} x2={clickMarker.x+12} y2={clickMarker.y} stroke="#f59e0b" strokeWidth="1.5"/>
                <line x1={clickMarker.x} y1={clickMarker.y-12} x2={clickMarker.x} y2={clickMarker.y+12} stroke="#f59e0b" strokeWidth="1.5"/>
              </g>
            )}

            {/* Zone dots */}
            {ZONE_SVG_POS.map((pos,i)=>{
              const rl  = dotRisks[i]
              const col = rl ? riskColors(rl).dot : '#3b82f6'
              const bgc = rl ? riskColors(rl).light : '#eff6ff'
              const isHov = hoveredZone===i
              return (
                <g key={i} style={{cursor:'pointer'}} onClick={e=>{e.stopPropagation();runMapPredict(ZONES[i].lat,ZONES[i].lon,ZONES[i].name,i)}}
                  onMouseEnter={()=>setHoveredZone(i)} onMouseLeave={()=>setHoveredZone(null)}>
                  {/* Pulse ring */}
                  <circle cx={pos.x} cy={pos.y} r={isHov?22:16} fill={col} opacity="0.12" style={{transition:'r 0.2s'}}/>
                  <circle cx={pos.x} cy={pos.y} r={isHov?14:10} fill={col} opacity="0.2" style={{transition:'r 0.2s'}}/>
                  {/* Main dot */}
                  <circle cx={pos.x} cy={pos.y} r={isHov?8:6} fill={col} stroke="white" strokeWidth="2" style={{transition:'r 0.2s'}}/>
                  {/* Label */}
                  <rect x={pos.x-28} y={pos.y+10} width={56} height={14} rx={4} fill="white" opacity="0.92"/>
                  <text x={pos.x} y={pos.y+20} fontSize="9" fill="#1e293b" textAnchor="middle" fontWeight="700" fontFamily="sans-serif">{ZONES[i].name.split(',')[0]}</text>
                  {/* Tooltip on hover */}
                  {isHov && (
                    <g>
                      <rect x={pos.x-52} y={pos.y-58} width={104} height={44} rx={6} fill="white" stroke="#e2e8f0" strokeWidth="1" filter="url(#shadow)"/>
                      <text x={pos.x} y={pos.y-42} fontSize="10" fill="#1e293b" textAnchor="middle" fontWeight="700" fontFamily="sans-serif">{ZONES[i].name}</text>
                      <text x={pos.x} y={pos.y-30} fontSize="9" fill="#64748b" textAnchor="middle" fontFamily="sans-serif">{ZONES[i].type}</text>
                      <text x={pos.x} y={pos.y-18} fontSize="8" fill={col} textAnchor="middle" fontWeight="600" fontFamily="sans-serif">{rl?`${rl} Risk`:'Click to analyze'}</text>
                    </g>
                  )}
                </g>
              )
            })}

            <defs>
              <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.1"/>
              </filter>
            </defs>
          </svg>

          {mapLoading&&(
            <div style={{position:'absolute',top:'50%',left:'50%',transform:'translate(-50%,-50%)',background:'white',borderRadius:12,padding:'12px 20px',boxShadow:'0 4px 20px rgba(0,0,0,0.12)',display:'flex',alignItems:'center',gap:10}}>
              <div style={{width:16,height:16,border:'2px solid #3b82f6',borderTopColor:'transparent',borderRadius:'50%',animation:'spin 0.8s linear infinite'}}/>
              <span style={{fontSize:13,fontWeight:600,color:'#374151'}}>Fetching flood data…</span>
            </div>
          )}
        </div>

        <div style={{padding:'0.6rem 1.25rem',background:'#f8fafc',borderTop:'1px solid #f1f5f9',fontSize:11,color:'#94a3b8',display:'flex',justifyContent:'space-between',flexWrap:'wrap',gap:4}}>
          <span>📌 6 preset flood zones monitored · Click anywhere on the map for custom coordinates</span>
          <span>Data: GloFAS + Open-Meteo · No API key required</span>
        </div>
      </div>

      {mapError&&<div style={{background:'#fff5f5',border:'1px solid #fca5a5',borderRadius:12,padding:'12px 16px',color:'#dc2626',fontSize:13,marginBottom:'1rem',display:'flex',alignItems:'center',gap:8}}>⚠ {mapError}</div>}
      {mapResult&&<ResultPanel data={mapResult} locationName={mapName}/>}
    </div>
  )
}

// ─── Simulate Tab ─────────────────────────────────────────────────────────────

function SimulateTab() {
  const [rain,      setRain]      = useState(25)
  const [moist,     setMoist]     = useState(30)
  const [discharge, setDischarge] = useState(5)
  const moistVal  = moist/100
  const {riskScore,riskLevel,flood}=computeRisk(rain,moistVal,discharge)
  const {color,light,border,dot}=riskColors(riskLevel)
  const pct    = Math.min((riskScore/70)*100,100)
  const total  = Math.max(riskScore,0.01)
  const pPct   = Math.round((rain*0.4/total)*100)
  const mPct   = Math.round((moistVal*100*0.3/total)*100)
  const dPct   = Math.round((discharge*0.3/total)*100)

  const Slider=({label,icon,unit,min,max,value,onChange,display,thresholds})=>{
    const pct=(value-min)/(max-min)*100
    const tc=value>=thresholds[1]?'#ef4444':value>=thresholds[0]?'#f59e0b':'#10b981'
    return(
      <div style={{marginBottom:'1.1rem'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:6}}>
          <span style={{fontSize:13,fontWeight:600,color:'#374151'}}>{icon} {label}</span>
          <div style={{display:'flex',alignItems:'center',gap:6}}>
            <span style={{fontFamily:'Sora,monospace',fontSize:16,fontWeight:800,color:tc}}>{display}</span>
            <span style={{fontSize:11,color:'#94a3b8'}}>{unit}</span>
          </div>
        </div>
        <div style={{position:'relative',height:24,display:'flex',alignItems:'center'}}>
          <div style={{position:'absolute',left:0,right:0,height:8,background:'#e2e8f0',borderRadius:6,overflow:'hidden'}}>
            <div style={{width:`${pct}%`,height:'100%',background:`linear-gradient(90deg,#10b981,${tc})`,borderRadius:6,transition:'width 0.1s'}}/>
          </div>
          <input type="range" min={min} max={max} value={value} step="1" onChange={e=>onChange(+e.target.value)}
            style={{position:'relative',width:'100%',height:24,cursor:'pointer',accentColor:tc,background:'transparent'}}/>
        </div>
        <div style={{display:'flex',justifyContent:'space-between',fontSize:9,color:'#94a3b8',marginTop:2,fontFamily:'monospace'}}>
          <span>{min}</span>
          <span style={{color:'#f59e0b'}}>⚠ {thresholds[0]}</span>
          <span style={{color:'#ef4444'}}>🔴 {thresholds[1]}</span>
          <span>{max}</span>
        </div>
      </div>
    )
  }

  return(
    <div style={{animation:'slideUp 0.3s ease'}}>
      <div style={{background:'#fff',border:'1px solid #e5e7eb',borderRadius:16,padding:'1.25rem',boxShadow:'0 2px 12px rgba(0,0,0,0.06)',marginBottom:'1rem'}}>
        <div style={{fontWeight:700,fontSize:14,color:'#374151',marginBottom:4}}>🎛 Flood Risk Simulator</div>
        <div style={{fontSize:12,color:'#64748b',marginBottom:'1.25rem'}}>Drag sliders to see how rainfall, soil saturation, and river discharge combine to create flood risk — no API call needed.</div>

        <Slider label="Rainfall" icon="🌧" unit="mm/day" min={0} max={120} value={rain} onChange={setRain} display={rain} thresholds={[25,50]}/>
        <Slider label="Soil Moisture" icon="🌱" unit="index" min={0} max={100} value={moist} onChange={setMoist} display={moistVal.toFixed(2)} thresholds={[30,50]}/>
        <Slider label="River Discharge" icon="🏞" unit="m³/s" min={0} max={30} value={discharge} onChange={setDischarge} display={discharge} thresholds={[6,12]}/>
      </div>

      {/* Live result card */}
      <div style={{background:light,border:`1.5px solid ${border}`,borderRadius:16,padding:'1.25rem',boxShadow:'0 2px 12px rgba(0,0,0,0.06)'}}>
        <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:14,flexWrap:'wrap'}}>
          <div style={{width:12,height:12,borderRadius:'50%',background:dot,boxShadow:`0 0 0 3px ${border}`}}/>
          <span style={{fontWeight:800,fontSize:16,color}}>{riskLevel.toUpperCase()} RISK</span>
          <div style={{marginLeft:'auto',background:flood?'#fee2e2':'#ecfdf5',border:`1px solid ${flood?'#fca5a5':'#6ee7b7'}`,borderRadius:20,padding:'4px 12px'}}>
            <span style={{fontSize:12,fontWeight:700,color:flood?'#dc2626':'#059669'}}>{flood?'⚠ Flood Predicted':'✓ No Flood'}</span>
          </div>
        </div>

        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
          <span style={{fontSize:12,fontWeight:600,color:'#475569'}}>Composite Score</span>
          <span style={{fontFamily:'Sora,monospace',fontWeight:800,fontSize:15,color}}>{riskScore} <span style={{color:'#94a3b8',fontSize:12,fontWeight:400}}>/ 70</span></span>
        </div>
        <div style={{height:12,background:'#fff',borderRadius:8,overflow:'hidden',border:'1px solid #e2e8f0',marginBottom:'1rem'}}>
          <div style={{width:`${pct}%`,height:'100%',background:`linear-gradient(90deg,#10b981,${color})`,borderRadius:8,transition:'width 0.3s ease'}}/>
        </div>

        <div style={{fontWeight:700,fontSize:12,color:'#475569',marginBottom:8}}>Risk Factor Contributions</div>
        {[
          {label:'🌧 Precipitation (40% weight)',pct:pPct,color:'#3b82f6'},
          {label:'🌱 Soil Moisture (30% weight)',pct:mPct,color:'#f59e0b'},
          {label:'🏞 River Discharge (30% weight)',pct:dPct,color:'#ef4444'},
        ].map(r=>(
          <div key={r.label} style={{marginBottom:8}}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:3}}>
              <span style={{fontSize:12,color:'#374151'}}>{r.label}</span>
              <span style={{fontSize:12,fontWeight:700,color:r.color}}>{r.pct}%</span>
            </div>
            <div style={{height:6,background:'#fff',borderRadius:4,overflow:'hidden',border:'1px solid #e2e8f0'}}>
              <div style={{width:`${r.pct}%`,height:'100%',background:r.color,borderRadius:4,transition:'width 0.3s ease'}}/>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Main App ─────────────────────────────────────────────────────────────────

export default function App() {
  const [activeTab,     setActiveTab]     = useState('predict')
  const [result,        setResult]        = useState(null)
  const [locationName,  setLocationName]  = useState('')
  const [loadingIndex,  setLoadingIndex]  = useState(null)
  const [activeZone,    setActiveZone]    = useState(null)
  const [error,         setError]         = useState('')
  const [customLat,     setCustomLat]     = useState('')
  const [customLon,     setCustomLon]     = useState('')
  const [customLoading, setCustomLoading] = useState(false)
  const [autoRefresh,   setAutoRefresh]   = useState(false)
  const [countdown,     setCountdown]     = useState(0)
  const [clock,         setClock]         = useState('')
  const autoTimer    = useRef(null)
  const countdownRef = useRef(null)
  const lastQuery    = useRef(null)

  useEffect(()=>{
    const tick=()=>setClock(new Date().toUTCString().replace(' GMT',''))
    tick(); const t=setInterval(tick,1000); return()=>clearInterval(t)
  },[])

  const run = useCallback(async(lat,lon,name,zoneIndex=null)=>{
    setError(''); setResult(null)
    lastQuery.current={lat,lon,name,zoneIndex}
    try {
      const data=await fetchFloodData(lat,lon)
      setResult(data); setLocationName(name)
      if(zoneIndex!==null) setActiveZone(zoneIndex)
    } catch(e) {
      setError(e.message||'Failed to fetch data')
      if(zoneIndex!==null) setActiveZone(null)
    }
  },[])

  const handleZoneClick=async(i)=>{
    if(loadingIndex!==null)return
    setActiveZone(null); setLoadingIndex(i)
    await run(ZONES[i].lat,ZONES[i].lon,ZONES[i].name,i)
    setLoadingIndex(null)
  }

  const handleCustom=async()=>{
    const lat=parseFloat(customLat),lon=parseFloat(customLon)
    if(isNaN(lat)||isNaN(lon)||lat<-90||lat>90||lon<-180||lon>180){
      setError('Enter valid coordinates: Latitude (−90 to 90), Longitude (−180 to 180)'); return
    }
    setActiveZone(null); setCustomLoading(true)
    await run(lat,lon,`${lat.toFixed(4)}°N, ${Math.abs(lon).toFixed(4)}°W`)
    setCustomLoading(false)
  }

  const manualRefresh=async()=>{
    if(!lastQuery.current)return
    const{lat,lon,name,zoneIndex}=lastQuery.current
    if(zoneIndex!==null){setLoadingIndex(zoneIndex);await run(lat,lon,name,zoneIndex);setLoadingIndex(null)}
    else{setCustomLoading(true);await run(lat,lon,name);setCustomLoading(false)}
  }

  const toggleAutoRefresh=()=>{
    if(autoRefresh){
      clearInterval(autoTimer.current);clearInterval(countdownRef.current)
      setAutoRefresh(false);setCountdown(0)
    } else {
      setAutoRefresh(true);setCountdown(120)
      countdownRef.current=setInterval(()=>setCountdown(c=>{if(c<=1){manualRefresh();return 120}return c-1}),1000)
    }
  }

  const tabs=[
    {id:'predict',label:'🔍 Predict'},
    {id:'map',    label:'🗺 Map'},
    {id:'simulate',label:'🎛 Simulate'},
  ]

  return(
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;600;700;800&family=DM+Sans:wght@300;400;500;600&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        body{background:#f0f7ff;color:#1e293b;font-family:'DM Sans',sans-serif;min-height:100vh;}
        @keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(.85)}}
        @keyframes spin{to{transform:rotate(360deg)}}
        @keyframes slideUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        @keyframes borderPulse{0%,100%{border-color:rgba(251,191,36,.4)}50%{border-color:#f59e0b}}
        input[type=number]:focus{outline:none;border-color:#3b82f6!important;box-shadow:0 0 0 3px rgba(59,130,246,0.1);}
        input[type=number]::placeholder{color:#94a3b8;}
        input[type=range]{-webkit-appearance:none;appearance:none;}
        button:disabled{opacity:0.45;cursor:not-allowed!important;}
        ::-webkit-scrollbar{width:6px;}
        ::-webkit-scrollbar-track{background:#f1f5f9;}
        ::-webkit-scrollbar-thumb{background:#cbd5e1;border-radius:3px;}
      `}</style>

      <div style={{maxWidth:860,margin:'0 auto',padding:'1.5rem 1rem 3rem'}}>

        {/* Header */}
        <div style={{background:'#fff',border:'1px solid #e5e7eb',borderRadius:20,padding:'1.25rem 1.5rem',marginBottom:'1.25rem',boxShadow:'0 2px 12px rgba(0,0,0,0.06)',display:'flex',alignItems:'flex-start',gap:16,flexWrap:'wrap'}}>
          <div style={{flex:1,minWidth:200}}>
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}>
              <div style={{width:10,height:10,borderRadius:'50%',background:'#10b981',boxShadow:'0 0 0 3px rgba(16,185,129,0.2)',animation:'pulse 2s infinite'}}/>
              <span style={{fontSize:11,fontWeight:700,color:'#10b981',letterSpacing:'0.08em'}}>LIVE · REAL-TIME DATA</span>
            </div>
            <div style={{fontFamily:'Sora,sans-serif',fontSize:26,fontWeight:800,color:'#0f172a',letterSpacing:'-0.02em',lineHeight:1.1}}>
              FloodWatch <span style={{color:'#3b82f6'}}>v3</span>
            </div>
            <div style={{fontSize:13,color:'#64748b',marginTop:4}}>GloFAS · Open-Meteo · On-device AI Analysis</div>
            <div style={{display:'inline-flex',alignItems:'center',gap:5,background:'#ecfdf5',border:'1px solid #6ee7b7',borderRadius:20,padding:'3px 10px',fontSize:10,fontWeight:700,color:'#059669',letterSpacing:'0.06em',marginTop:8}}>
              ✓ 100% FREE · NO API KEYS
            </div>
          </div>
          <div style={{textAlign:'right',minWidth:180}}>
            <div style={{fontFamily:'Sora,monospace',fontSize:10,color:'#94a3b8',lineHeight:1.8}}>
              <div>{clock}</div>
              <div style={{fontWeight:600,color:'#64748b'}}>UTC · LIVE FEED</div>
            </div>
            {autoRefresh&&(
              <div style={{marginTop:6,display:'inline-flex',alignItems:'center',gap:5,background:'#ecfdf5',border:'1px solid #6ee7b7',borderRadius:20,padding:'3px 10px'}}>
                <div style={{width:6,height:6,borderRadius:'50%',background:'#10b981',animation:'pulse 1s infinite'}}/>
                <span style={{fontSize:10,fontWeight:700,color:'#059669'}}>AUTO REFRESH · {countdown}s</span>
              </div>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div style={{display:'flex',gap:6,marginBottom:'1rem',background:'#fff',border:'1px solid #e5e7eb',borderRadius:14,padding:5,boxShadow:'0 1px 4px rgba(0,0,0,0.04)'}}>
          {tabs.map(t=>(
            <button key={t.id} onClick={()=>setActiveTab(t.id)}
              style={{flex:1,background:activeTab===t.id?'#3b82f6':'transparent',border:'none',borderRadius:10,padding:'9px 14px',cursor:'pointer',fontSize:13,fontWeight:activeTab===t.id?700:500,color:activeTab===t.id?'#fff':'#64748b',transition:'all 0.2s',letterSpacing:'0.01em'}}>
              {t.label}
            </button>
          ))}
        </div>

        {/* PREDICT TAB */}
        {activeTab==='predict'&&(
          <div>
            {/* Refresh controls */}
            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:'1rem',flexWrap:'wrap'}}>
              <button onClick={manualRefresh} disabled={!lastQuery.current||loadingIndex!==null||customLoading}
                style={{background:'#fff',border:'1px solid #e5e7eb',borderRadius:10,padding:'8px 16px',fontWeight:600,fontSize:12,color:'#374151',cursor:'pointer',display:'flex',alignItems:'center',gap:6,boxShadow:'0 1px 3px rgba(0,0,0,0.06)'}}>
                ↻ Refresh
              </button>
              <button onClick={toggleAutoRefresh}
                style={{background:autoRefresh?'#ecfdf5':'#fff',border:`1px solid ${autoRefresh?'#6ee7b7':'#e5e7eb'}`,borderRadius:10,padding:'8px 16px',fontWeight:600,fontSize:12,color:autoRefresh?'#059669':'#374151',cursor:'pointer',boxShadow:'0 1px 3px rgba(0,0,0,0.06)'}}>
                Auto: {autoRefresh?'ON':'OFF'}
              </button>
              {autoRefresh&&countdown>0&&<span style={{fontSize:11,color:'#94a3b8'}}>Next in {countdown}s</span>}
            </div>

            {/* Zone buttons */}
            <div style={{display:'grid',gridTemplateColumns:'repeat(2,1fr)',gap:8,marginBottom:'1rem'}}>
              {ZONES.map((z,i)=>{
                const isLoad=loadingIndex===i
                const isActive=activeZone===i
                return(
                  <button key={i} onClick={()=>handleZoneClick(i)} disabled={loadingIndex!==null}
                    style={{background:isActive?'#eff6ff':'#fff',border:`1.5px solid ${isLoad?'#f59e0b':isActive?'#3b82f6':'#e5e7eb'}`,borderRadius:12,padding:'12px 14px',cursor:loadingIndex!==null?'not-allowed':'pointer',textAlign:'left',transition:'all 0.2s',animation:isLoad?'borderPulse 1s infinite':'none',boxShadow:isActive?'0 0 0 3px rgba(59,130,246,0.1)':'0 1px 3px rgba(0,0,0,0.04)'}}>
                    <div style={{fontSize:13,fontWeight:700,color:isActive?'#1d4ed8':'#1e293b'}}>{z.name}</div>
                    <div style={{fontSize:10,color:'#94a3b8',marginTop:2,fontWeight:600,letterSpacing:'0.04em'}}>{z.type.toUpperCase()}</div>
                    <div style={{fontSize:9,color:'#cbd5e1',marginTop:3,fontFamily:'monospace'}}>{z.lat}°N  {Math.abs(z.lon)}°W</div>
                  </button>
                )
              })}
            </div>

            {/* Custom coordinates */}
            <div style={{display:'flex',gap:8,marginBottom:'1rem',flexWrap:'wrap'}}>
              <input type="number" step="0.0001" placeholder="Latitude (e.g. 30.2672)" value={customLat} onChange={e=>setCustomLat(e.target.value)}
                style={{flex:1,minWidth:140,background:'#fff',border:'1px solid #e5e7eb',borderRadius:10,padding:'10px 14px',color:'#1e293b',fontFamily:'Sora,monospace',fontSize:12,transition:'all 0.2s'}}/>
              <input type="number" step="0.0001" placeholder="Longitude (e.g. -97.7431)" value={customLon} onChange={e=>setCustomLon(e.target.value)}
                style={{flex:1,minWidth:140,background:'#fff',border:'1px solid #e5e7eb',borderRadius:10,padding:'10px 14px',color:'#1e293b',fontFamily:'Sora,monospace',fontSize:12,transition:'all 0.2s'}}/>
              <button onClick={handleCustom} disabled={customLoading||loadingIndex!==null}
                style={{background:'#3b82f6',color:'#fff',border:'none',borderRadius:10,padding:'10px 20px',fontWeight:700,fontSize:12,cursor:'pointer',whiteSpace:'nowrap',boxShadow:'0 2px 8px rgba(59,130,246,0.3)'}}>
                {customLoading?'Loading…':'Analyze ↗'}
              </button>
            </div>

            {error&&<div style={{background:'#fff5f5',border:'1px solid #fca5a5',borderRadius:12,padding:'12px 16px',color:'#dc2626',fontSize:13,marginBottom:'1rem',display:'flex',alignItems:'center',gap:8}}>⚠ {error}</div>}
            {(loadingIndex!==null||customLoading)&&(
              <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:10,padding:16,marginBottom:'1rem'}}>
                <div style={{width:18,height:18,border:'2.5px solid #3b82f6',borderTopColor:'transparent',borderRadius:'50%',animation:'spin 0.8s linear infinite'}}/>
                <span style={{fontSize:13,fontWeight:600,color:'#3b82f6'}}>Fetching live data{loadingIndex!==null?` for ${ZONES[loadingIndex].name}`:''}…</span>
              </div>
            )}
            {result&&<ResultPanel data={result} locationName={locationName}/>}
          </div>
        )}

        {activeTab==='map'&&<MapTab/>}
        {activeTab==='simulate'&&<SimulateTab/>}

        <div style={{textAlign:'center',marginTop:'2rem',fontSize:11,color:'#94a3b8'}}>
          FloodWatch v3 · Data: GloFAS / Open-Meteo · Analysis: On-device · Cost: $0
        </div>
      </div>
    </>
  )
}