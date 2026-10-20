import {useState} from 'react';
import type {RecordItem} from '../lib/model';
import {ratingRange, rangeMark} from '../lib/journal-view';

export default function RatingRangeChart({days, rowsFor, colors}: {
 days: string[]; rowsFor: (day: string) => RecordItem[]; colors: string[];
}) {
 const [selected, setSelected] = useState('');
 const describe = (day: string) => {
  const range = ratingRange(rowsFor(day));
  return range ? `${day} · 評価${range.min === range.max ? `${range.min}のみ` : `${range.min}〜${range.max}`} · ${range.count}件` : `${day} · 評価の記録なし`;
 };
 return <>
  <div className="distribution-chart">
   <div className="zero-line" aria-hidden="true"><span>3</span></div>
   <div className="fourteen-columns">{days.map(day => {
    const range = ratingRange(rowsFor(day));
    return <button className="daily-column range-day" key={day} onClick={() => setSelected(day)} aria-label={describe(day)}>
     <span className="diverging">{range && <i className={`range-mark${range.min === range.max ? ' range-circle' : ''}`} style={rangeMark(range.min, range.max, colors)}/>}</span>
     <span className="chart-count">{range?.count || '—'}</span><span className="chart-date">{Number(day.slice(-2))}</span>
    </button>;
   })}</div>
  </div>
  <p className="range-detail" role="status">{describe(days.includes(selected) ? selected : days[days.length - 1])}</p>
 </>;
}
