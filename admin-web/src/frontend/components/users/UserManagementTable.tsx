import { useState } from 'react';
import { ERROR_MESSAGES } from '../../constants/messages';
import { changeUserPassword, deleteUser, updateUser } from '../../services/users.service';
import type { AppUser } from '../../types/user.types';
import { getUserDisplayName } from '../../utils/userDisplay';
import { ChangePasswordModal } from './ChangePasswordModal';
import { DeleteUserDialog } from './DeleteUserDialog';
import { EditUserModal } from './EditUserModal';
import { UsersTable } from './UsersTable';

type UserAction = 'edit' | 'password' | 'delete';

interface UserManagementTableProps {
  users: AppUser[];
  /** Muestra a qué congregación pertenece cada usuario. */
  congregationNames?: Map<string, string>;
  onChanged: (notice: string) => void;
}

/** Tabla de usuarios con sus acciones: editar, cambiar contraseña y eliminar. */
export function UserManagementTable({ users, congregationNames, onChanged }: UserManagementTableProps) {
  const [target, setTarget] = useState<{ user: AppUser; action: UserAction } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const open = (action: UserAction) => (user: AppUser) => {
    setError('');
    setTarget({ user, action });
  };
  const close = () => setTarget(null);
  const userFor = (action: UserAction) => (target?.action === action ? target.user : null);

  async function run(operation: (congregationId: string, userId: string) => Promise<unknown>, notice: string, fallback: string) {
    if (!target) return;
    const { user } = target;
    setSaving(true);
    setError('');
    try {
      await operation(user.congregationId ?? '', user.id);
      close();
      onChanged(`${getUserDisplayName(user)}: ${notice}`);
    } catch (operationError) {
      setError(operationError instanceof Error ? operationError.message : fallback);
    } finally {
      setSaving(false);
    }
  }

  const dialog = { saving, error, onClose: close };

  return (
    <>
      <UsersTable
        users={users}
        congregationNames={congregationNames}
        onEdit={open('edit')}
        onChangePassword={open('password')}
        onDelete={open('delete')}
      />
      <EditUserModal
        {...dialog}
        user={userFor('edit')}
        isOpen={target?.action === 'edit'}
        onSave={(_id, payload) => run((congregationId, userId) => updateUser(congregationId, userId, payload), 'datos actualizados.', ERROR_MESSAGES.updateUser)}
      />
      <ChangePasswordModal
        {...dialog}
        user={userFor('password')}
        isOpen={target?.action === 'password'}
        onSave={(_id, password) => run((congregationId, userId) => changeUserPassword(congregationId, userId, password), 'contraseña cambiada.', ERROR_MESSAGES.changePassword)}
      />
      <DeleteUserDialog
        user={userFor('delete')}
        loading={saving}
        error={error}
        onCancel={close}
        onConfirm={() => run(deleteUser, 'usuario eliminado.', ERROR_MESSAGES.deleteUser)}
      />
    </>
  );
}
