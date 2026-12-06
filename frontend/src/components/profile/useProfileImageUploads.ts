import { useState, type ChangeEvent, type Dispatch, type SetStateAction } from 'react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import type { User } from '@/types';

interface UseProfileImageUploadsOptions {
  setProfileUser: Dispatch<SetStateAction<User | null>>;
  showToast: (message: string) => void;
}

export function useProfileImageUploads({ setProfileUser, showToast }: UseProfileImageUploadsOptions) {
  const updateUser = useAuthStore((state) => state.updateUser);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleUpload = (
    event: ChangeEvent<HTMLInputElement>,
    field: 'avatar' | 'banner_image',
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (JPEG, PNG, WEBP)');
      setTimeout(() => setUploadError(null), 3500);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setUploadError(field === 'avatar'
        ? 'Image size must be under 5MB'
        : 'Banner image size must be under 5MB');
      setTimeout(() => setUploadError(null), 3500);
      return;
    }

    const setUploading = field === 'avatar' ? setUploadingAvatar : setUploadingBanner;
    setUploading(true);
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        if (typeof reader.result !== 'string') {
          throw new Error('Unable to read the selected image');
        }

        const res = field === 'avatar'
          ? await api.users.update({ avatar: reader.result })
          : await api.users.update({ banner_image: reader.result });
        if (!res.ok || !res.user) {
          setUploadError(field === 'avatar'
            ? 'Failed to save profile picture'
            : 'Failed to save cover photo');
          setTimeout(() => setUploadError(null), 3500);
          return;
        }

        const updatedUser = res.user;
        updateUser(updatedUser);
        setProfileUser((previous) => {
          if (!previous) return updatedUser;
          if (field === 'avatar') return { ...previous, avatar: updatedUser.avatar };
          return { ...previous, banner: updatedUser.banner, banner_image: updatedUser.banner_image };
        });
        showToast(field === 'avatar' ? 'Profile photo updated' : 'Cover photo updated');
      } catch (error) {
        setUploadError(error instanceof Error
          ? error.message
          : field === 'avatar' ? 'Error uploading profile photo' : 'Error uploading banner photo');
        setTimeout(() => setUploadError(null), 3500);
      } finally {
        setUploading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return {
    uploadingAvatar,
    uploadingBanner,
    uploadError,
    setUploadError,
    handleAvatarFileChange: (event: ChangeEvent<HTMLInputElement>) => handleUpload(event, 'avatar'),
    handleBannerFileChange: (event: ChangeEvent<HTMLInputElement>) => handleUpload(event, 'banner_image'),
  };
}
