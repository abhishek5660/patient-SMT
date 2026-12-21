// Returns a message describing what is wrong with a password, or null when it is fine.
// Admin accounts need a stronger password than patient and doctor accounts.
const passwordProblem = (password, role) => {
    if (typeof password !== 'string' || !password.trim()) return 'Please enter a password';
    if (password.length > 128) return 'Password is too long';
    if (role === 'admin' || role === 'receptionist') {
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
            return `${role === 'admin' ? 'Admin' : 'Staff'} password must be at least 8 characters and include letters and numbers`;
        }
        return null;
    }
    return password.length < 6 ? 'Password must be at least 6 characters' : null;
};

module.exports = { passwordProblem };
