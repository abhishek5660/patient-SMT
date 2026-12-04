import API_BASE_URL from '../../config';

// Full address of an uploaded profile photo, or null when the user has none
export const profileImageUrl = (path) =>
    path && path !== 'default-profile.png' ? `${API_BASE_URL}${path.startsWith('/') ? '' : '/'}${path}` : null;
