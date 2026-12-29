const field = document.getElementById('operator');
export let operator = sessionStorage.getItem('recordingLabel') || 'visitor';
field.value = operator;
field.addEventListener('change', () => {
  operator = field.value.trim() || 'visitor';
  field.value = operator;
  sessionStorage.setItem('recordingLabel', operator);
});
