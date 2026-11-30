import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { applyWeaponTuning, readWeaponTuning, tunableFields, tuningStorageKey, weaponIds, weaponTable } from '../games/startrail/weapon-table.ts';
import type { TuningField, Weapon, WeaponTuning } from '../games/startrail/weapon-table.ts';
import './startrail-weapons.css';

const fieldLabels: Record<TuningField, string> = {
  range: '사거리', damage: '피해', impulse: '넉백', accuracy: '정확도 (0~1)', interval: '발사 간격 (초)',
  capacity: '탄창 용량', magazines: '총 탄창 수', reload: '장전 (초)', speed: '투사체 속도', pierce: '최대 관통 대상',
  chance: '상태이상 확률 (0~1)', arc: '공격 반각 (rad)', lifetime: '유지 (초)', pulseEvery: '발사 주기 (초)',
  radius: '효과 반경', maxActive: '동시 설치 수', arming: '기동 지연 (초)', spikeSpeed: '가시 속도',
  steering: '유도 선회 (rad/s)', reboundCooldown: '튕김 재판정 (초)', allyDamage: '아군 피해',
  falloff: '최외곽 적 피해 감소율', allyFalloff: '최외곽 아군 피해 감소율',
};
const attackTypes = { melee: '근접', ballistic: '탄도', beam: '관통', medical: '의료', flame: '분사', orb: '구체',
  bounce: '반동 유도', grenade: '유탄', trap: '매설 덫' };
const elements = { physical: '물리', electric: '전기', fire: '화염', ice: '냉기', healing: '치유' };
const statuses = { ignition: '점화', freeze: '빙결', stun: '기절', shock: '감전', poison: '맹독' };
const fields = Object.keys(fieldLabels) as TuningField[];

function saved(): WeaponTuning {
  try { return readWeaponTuning(JSON.parse(localStorage.getItem(tuningStorageKey) ?? '{}')); }
  catch { return {}; }
}

function WeaponEditor() {
  const [tuning, setTuning] = useState(saved);
  const [notice, setNotice] = useState('');
  const [selected, select] = useState<Weapon>('pulse');
  const stats = applyWeaponTuning(tuning);
  const spec = stats[selected];

  function change(field: TuningField, value: number) {
    setTuning(previous => ({ ...previous, [selected]: { ...previous[selected], [field]: value } }));
    setNotice('');
  }

  function save() {
    const valid = readWeaponTuning(tuning);
    const rejected = weaponIds.some(weapon => Object.keys(tuning[weapon] ?? {}).length !== Object.keys(valid[weapon] ?? {}).length);
    if (rejected) { setNotice('수정한 수치 중 범위 또는 간격을 벗어난 값이 있습니다. 입력값을 확인하세요.'); return; }
    try {
      localStorage.setItem(tuningStorageKey, JSON.stringify(valid));
      setNotice('저장했습니다. 로컬 연습 화면을 새로 열면 적용됩니다.');
    } catch { setNotice('브라우저 저장소에 기록할 수 없습니다.'); }
  }

  function exportTable() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(stats, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'startrail-weapon-table.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  return <main>
    <header>
      <a href="/">Noriverse</a>
      <h1>별길 탐사대 무기 밸런스</h1>
      <p>수치 변경은 이 브라우저의 로컬 연습에 적용됩니다. 협동은 저장소의 기본 테이블을 사용합니다.</p>
    </header>
    <div className="grid">
      <nav aria-label="무기 목록">
        {weaponIds.map(id => <button key={id} aria-current={id === selected} onClick={() => select(id)}>
          <i style={{ background: stats[id].color }} />{stats[id].name}<small>{elements[stats[id].element]}</small>
        </button>)}
      </nav>
      <section>
        <h2>{spec.name}</h2>
        <p>{spec.description[0]}</p>
        <div className="tags">{attackTypes[spec.mode]} · {elements[spec.element]}{spec.status && ' · ' + statuses[spec.status]}</div>
        <form onSubmit={event => { event.preventDefault(); save(); }}>
          <div className="fields" key={selected}>
            {fields.filter(field => typeof spec[field] === 'number' && (spec.mode !== 'melee' || !['capacity', 'magazines', 'reload'].includes(field))).map(field => (
              <label key={field}>{fieldLabels[field]}<input type="number" required min={tunableFields[field][0]} max={tunableFields[field][1]}
                step={['capacity', 'magazines', 'pierce', 'maxActive'].includes(field) ? 1 : 'any'}
                value={Number.isNaN(spec[field]) ? '' : spec[field]} onChange={event => change(field, event.currentTarget.valueAsNumber)} />
                <small>기본 {String(field in weaponTable[selected] ? (weaponTable[selected] as typeof spec)[field] : '')}</small>
              </label>
            ))}
          </div>
          {spec.spread && <p>산탄 각도 (rad) {spec.spread.join(' · ')}</p>}
          <div className="actions">
            <button type="submit">수치 저장</button>
            <button type="button" onClick={() => { setTuning({}); setNotice('기본값으로 되돌렸습니다. 적용하려면 저장하세요.'); }}>기본값</button>
            <button type="button" onClick={exportTable}>테이블 내보내기</button>
          </div>
        </form>
        {notice && <p role="status">{notice}</p>}
      </section>
    </div>
    <section className="overview">
      <h2>전체 무기 비교</h2>
      <div className="scroll"><table>
        <thead><tr><th scope="col">무기</th><th scope="col">속성</th><th scope="col">방식</th>{fields.map(field => <th key={field} scope="col">{fieldLabels[field]}</th>)}</tr></thead>
        <tbody>{weaponIds.map(id => <tr key={id}>
          <th scope="row">{stats[id].name}</th><td>{elements[stats[id].element]}</td><td>{attackTypes[stats[id].mode]}</td>
          {fields.map(field => <td key={field}>{stats[id][field] ?? '—'}</td>)}
        </tr>)}</tbody>
      </table></div>
    </section>
  </main>;
}

createRoot(document.getElementById('root')!).render(<WeaponEditor />);
