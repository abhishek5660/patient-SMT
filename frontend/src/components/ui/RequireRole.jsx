import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

// Sends visitors to the right place. This is for convenience only: the server
// checks the role again on every request.
const RequireRole = ({ role, children }) => {
    const { user } = useAuth();
    if (!user) return <Navigate to="/login" replace />;
    if (user.role !== role) return <Navigate to={`/${user.role}-dashboard`} replace />;
    return children;
};

export default RequireRole;
