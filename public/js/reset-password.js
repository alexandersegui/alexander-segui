import { supabase } from './supabase.js';

const form = document.querySelector('#reset-password-form');
const password = document.querySelector('#new-password');
const confirm = document.querySelector('#confirm-password');
const message = document.querySelector('#reset-message');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (password.value.length < 8) {
    message.textContent = 'La contraseña debe tener al menos 8 caracteres.';
    return;
  }
  if (password.value !== confirm.value) {
    message.textContent = 'Las contraseñas no coinciden.';
    return;
  }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  message.textContent = 'Guardando contraseña…';
  const { error } = await supabase.auth.updateUser({ password: password.value });
  if (error) {
    message.textContent = 'No se ha podido actualizar la contraseña. Abre de nuevo el enlace de recuperación o solicita otro desde el panel.';
    button.disabled = false;
    return;
  }
  message.textContent = 'Contraseña actualizada. Ya puedes entrar en administración.';
  password.value = '';
  confirm.value = '';
  setTimeout(() => { location.href = '/admin'; }, 1200);
});
