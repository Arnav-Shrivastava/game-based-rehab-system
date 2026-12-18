import { Storage } from '../storage.js';
import { UI } from '../ui.js';
import { h, fill, $ } from '../dom.js';
import { icon } from '../icons.js';
import { mountShell, refreshPatient } from '../shell.js';

const list = h('div', { class: 'people' });
const search = h('input', { class: 'input', type: 'search', placeholder: 'Search by name or code', 'aria-label': 'Search patients', oninput: render });

function render() {
  const q = search.value.trim().toLowerCase(), active = Storage.getActivePatient()?.id, research = Storage.getSettings().researchMode;
  const people = Storage.getPatients().filter(p => !q || p.code.toLowerCase().includes(q) || (!research && p.name.toLowerCase().includes(q)));
  fill(list, people.length ? people.map(p => {
    const n = Storage.getSessionsForPatient(p.id).length;
    return h('article', { class: 'person' + (p.id === active ? ' on' : '') },
      h('button', { class: 'person-main', onclick: () => choose(p) },
        h('b', { class: 'code' }, p.code),
        h('span', {}, h('strong', {}, UI.patientName(p)),
          h('small', {}, [p.age && `Age ${p.age}`, !research && p.diagnosis, ['left', 'right'].includes(p.affectedSide) && `Weaker side: ${p.affectedSide}`, `${n} session${n === 1 ? '' : 's'}`].filter(Boolean).join(' · ')))),
      h('div', { class: 'person-actions' },
        h('button', { class: 'icon-btn', title: 'Edit', 'aria-label': `Edit ${p.code}`, onclick: () => edit(p) }, icon('edit')),
        h('button', { class: 'icon-btn', title: 'Delete', 'aria-label': `Delete ${p.code}`, onclick: () => remove(p, n) }, icon('trash'))));
  }) : h('p', { class: 'muted' }, q ? 'No patient matches.' : 'No patients yet. Add the first one.'));
}
function choose(p) {
  Storage.setActivePatient(p.id);
  refreshPatient();
  location.href = 'home.html';
}
async function remove(p, n) {
  if (!await UI.confirmBox(`Delete ${UI.patientName(p)}?`, `This also deletes ${n} session${n === 1 ? '' : 's'}. It cannot be undone.`, 'Delete')) return;
  Storage.deletePatient(p.id);
  refreshPatient();
  render();
}

function edit(p) {
  const field = (label, input) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input);
  const select = (value, options) => h('select', { class: 'input' }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  const name = h('input', { class: 'input', value: p?.name || '', required: true, maxLength: 80 });
  const age = h('input', { class: 'input', type: 'number', min: 1, max: 120, value: p?.age || '', required: true });
  const gender = select(p?.gender || '', [['', 'Choose'], ['female', 'Female'], ['male', 'Male'], ['other', 'Other']]);
  const side = select(p?.affectedSide || 'none', [['none', 'None'], ['left', 'Left'], ['right', 'Right']]);
  const therapist = h('input', { class: 'input', value: p?.therapist || '', maxLength: 80 });
  const diagnosis = h('input', { class: 'input', value: p?.diagnosis || '', maxLength: 200 });
  const notes = h('textarea', { class: 'input', rows: 3 }, p?.notes || '');
  const child = h('input', { type: 'checkbox', checked: !!p?.child });
  gender.required = true;
  const d = h('dialog', { class: 'dialog' }, h('h2', {}, p ? 'Edit patient' : 'Add patient'),
    h('form', { onsubmit: e => {
      e.preventDefault();
      const data = { name: name.value.trim(), age: parseInt(age.value, 10), gender: gender.value, affectedSide: side.value,
        therapist: therapist.value.trim(), diagnosis: diagnosis.value.trim(), notes: notes.value.trim(), child: child.checked };
      if (!data.name) return name.focus();
      if (p) Storage.updatePatient(p.id, data);
      else Storage.addPatient(data);
      d.close();
      render();
      refreshPatient();
    } },
      field('Name or nickname', name),
      h('p', { class: 'muted small' }, 'For research, enter a nickname or initials. Exports use only the patient code.'),
      h('div', { class: 'two' }, field('Age', age), field('Gender', gender)),
      h('div', { class: 'two' }, field('Weaker side', side), field('Therapist', therapist)),
      field('Diagnosis', diagnosis), field('Notes', notes),
      h('label', { class: 'check' }, child, 'Child-friendly games: bigger targets, shorter and slower rounds'),
      h('div', { class: 'row end' }, h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, 'Cancel'),
        h('button', { class: 'btn btn-primary', type: 'submit' }, 'Save'))));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

mountShell('patient.html');
fill($('main'), h('div', { class: 'title-row' }, h('div', {}, h('h1', {}, 'Patients'), h('p', { class: 'muted' }, 'Touch a patient to start their session.')),
  h('button', { class: 'btn btn-primary', onclick: () => edit(null) }, icon('plus'), 'Add patient')), search, list);
render();
