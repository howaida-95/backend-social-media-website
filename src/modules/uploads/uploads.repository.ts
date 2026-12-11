import type { CreationAttributes } from 'sequelize';
import Upload from '@modules/uploads/uploads.model';
import type { UploadPurpose } from '@modules/uploads/uploads.types';

const uploadsRepository = {
  create: (attributes: CreationAttributes<Upload>) => Upload.create(attributes),
  findOwnedProfileImage: (
    uploadId: number,
    userId: number,
    purpose: Extract<UploadPurpose, 'avatar' | 'cover'>,
  ) =>
    Upload.findOne({
      where: {
        id: uploadId,
        userId,
        purpose,
        status: 'attached',
      },
    }),
};

export default uploadsRepository;
