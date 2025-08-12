// --- Firebase config ---
const firebaseConfig = {
    apiKey: "AIzaSyBjmTNOKz_kQccDF1Dq4_KAMBgvgL5cWIU",
    authDomain: "rndtest-ec9b6.firebaseapp.com",
    projectId: "rndtest-ec9b6",
    storageBucket: "rndtest-ec9b6.firebasestorage.app",
    messagingSenderId: "859742396808",
    appId: "1:859742396808:web:f98e04a9e9ca2fe66bda3d"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// Navigation Functions
function showSection(sectionId) {
    // Hide all sections
    document.querySelectorAll('.data-sections section').forEach(section => {
        section.classList.add('section-hidden');
        section.classList.remove('section-active');
    });
    
    // Show selected section
    const section = document.getElementById(sectionId);
    if (section) {
        section.classList.remove('section-hidden');
        section.classList.add('section-active');
    }
}

// Add navigation event listeners
document.addEventListener('DOMContentLoaded', () => {
    // Navigation handlers
    document.getElementById('boxesLink').addEventListener('click', (e) => {
        e.preventDefault();
        showSection('scb-section');
    });

    document.getElementById('ordersLink').addEventListener('click', (e) => {
        e.preventDefault();
        showSection('orders-section');
    });

    document.getElementById('usersLink').addEventListener('click', (e) => {
        e.preventDefault();
        showSection('users-section');
    });

    // Logout handler
    document.getElementById('logoutBtn').addEventListener('click', (e) => {
        e.preventDefault();
        auth.signOut().then(() => {
            window.location.href = 'register.html';
        });
    });
});

// Auth state handler
auth.onAuthStateChanged(async (user) => {
    if (!user) {
        window.location.href = 'register.html';
        return;
    }

    // Verify admin role
    const userDoc = await db.collection("users").doc(user.uid).get();
    if (!userDoc.exists || userDoc.data().role !== 'admin') {
        alert('Access denied: Admin privileges required');
        auth.signOut();
        return;
    }

    // Load all data
    try {
        await Promise.all([
            loadUsers(),
            loadSCBs(),
            loadOrders()
        ]);
        // Show default section (SCB)
        showSection('scb-section');
    } catch (err) {
        console.error('Error loading data:', err);
        alert('Error loading dashboard data');
    }
});

// Load Users
async function loadUsers() {
    const usersList = document.getElementById('users-list');
    const snapshot = await db.collection('users').get();
    
    const tableHtml = `
        <table class="admin-table">
            <thead>
                <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Address</th>
                    <th>Role</th>
                    <th>SCB Serial</th>
                    <th>Created</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${snapshot.docs.map(doc => {
                    const data = doc.data();
                    return `
                        <tr>
                            <td>${data.name || 'No Name'}</td>
                            <td>${data.email || 'N/A'}</td>
                            <td>${data.phone || 'N/A'}</td>
                            <td>${data.address || 'N/A'}</td>
                            <td>${data.role || 'user'}</td>
                            <td>${data.scbSerialNumber || 'N/A'}</td>
                            <td>${data.createdAt ? new Date(data.createdAt.seconds * 1000).toLocaleString() : 'N/A'}</td>
                            <td>
                                <button class="action-btn edit-btn" data-uid="${doc.id}">Edit</button>
                                <button class="action-btn delete-btn" data-uid="${doc.id}">Delete</button>
                            </td>
                        </tr>
                    `;
                }).join('')}
            </tbody>
        </table>
    `;
    
    usersList.innerHTML = snapshot.docs.length ? tableHtml : '<p class="no-data">No users found</p>';
}

// Load SCBs
async function loadSCBs() {
    const scbList = document.getElementById('scb-list');
    const snapshot = await db.collection('users').where('scbSerialNumber', '!=', null).get();
    
    const scbHtml = snapshot.docs.map(doc => {
        const data = doc.data();
        return `
            <div class="data-card">
                <h3>SCB: ${data.scbSerialNumber}</h3>
                <p>Owner: ${data.name || 'No Name'}</p>
                <p>Location: ${data.address || 'N/A'}</p>
                <p>Base QR Code: ${data.baseQrCode || 'N/A'}</p>
                <p>PIN Fallback: ${data.pinFallback || 'Not Set'}</p>
            </div>
        `;
    }).join('');
    
    scbList.innerHTML = scbHtml || '<p>No SCBs found</p>';
}

// Load Orders
async function loadOrders() {
    const ordersList = document.getElementById('orders-list');
    const snapshot = await db.collection('parcels').get();
    
    const ordersHtml = snapshot.docs.map(doc => {
        const data = doc.data();
        return `
            <div class="data-card">
                <h3>Order ID: ${doc.id}</h3>
                <p>Status: ${data.status || 'Unknown'}</p>
                <p>Delivery Address: ${data.deliveryAddress || 'N/A'}</p>
                <p>Courier ID: ${data.courierId || 'N/A'}</p>
                <p>QR Key ID: ${data.qrKeyId || 'N/A'}</p>
                <p>Delivered: ${data.deliveredAt ? new Date(data.deliveredAt.seconds * 1000).toLocaleString() : 'Pending'}</p>
                <p>Retrieved: ${data.retrievedAt ? new Date(data.retrievedAt.seconds * 1000).toLocaleString() : 'Pending'}</p>
            </div>
        `;
    }).join('');
    
    ordersList.innerHTML = ordersHtml || '<p>No orders found</p>';
}
