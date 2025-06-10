const signInBtn = document.getElementById('signInBtn');
const avatar = document.getElementById('avatar');
const loginModal = document.getElementById('loginModal');
const registerModal = document.getElementById('registerModal');
const spinner = document.getElementById('spinner');
const mainContent = document.getElementById('mainContent');

signInBtn.onclick = () => {
  loginModal.style.display = 'flex';
  mainContent.classList.add('blurred');
};

function closeModal() {
  loginModal.style.display = 'none';
  mainContent.classList.remove('blurred');
}

function switchToRegister() {
  loginModal.style.display = 'none';
  registerModal.style.display = 'flex';
}

function closeRegister() {
  registerModal.style.display = 'none';
  loginModal.style.display = 'flex'; 
}

function logout() {
  localStorage.removeItem('authToken');
  updateUI(false);
}

function updateUI(loggedIn, userEmail = '') {
  signInBtn.style.display = loggedIn ? 'none' : 'inline-block';
  avatar.style.display = loggedIn ? 'inline-block' : 'none';
  if (loggedIn) {
    document.getElementById("userEmailDisplay").textContent = userEmail;
  }
}

document.getElementById('loginForm').onsubmit = async function (e) {
  e.preventDefault();
  spinner.style.display = 'inline-block';
  const email = document.getElementById('username').value;
  const password = document.getElementById('password').value;
  try {
    const response = await fetch('/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const result = await response.json();
    if (response.ok && result.success) {
      localStorage.setItem('authToken', result.user);
      closeModal();
      updateUI(true, result.user);
    } else {
      alert(result.error || 'Login failed');
    }
  } catch (err) {
    alert('Network error during login');
  } finally {
    spinner.style.display = 'none';
  }
};

document.getElementById('registerForm').onsubmit = async function (e) {
  e.preventDefault();
  const email = document.getElementById('regUsername').value;
  const password = document.getElementById('regPassword').value;
  try {
    const response = await fetch('/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const result = await response.json();
    if (response.ok && result.success) {
      alert('Registered successfully!');
      closeRegister();
    } else {
      alert(result.error || 'Registration failed');
    }
  } catch (err) {
    alert('Network error during registration');
  }
};

const token = localStorage.getItem('authToken');
if (token) updateUI(true, token);
