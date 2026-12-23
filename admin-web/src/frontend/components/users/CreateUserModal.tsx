import { useState, type FormEvent } from 'react';
import { ERROR_MESSAGES } from '../../constants/messages';
import { createUser } from '../../services/users.service';
import type { NewUserPayload, UserCredentials } from '../../types/user.types';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';

interface CreateUserModalProps {
  /** Con una sola congregación no se muestra el selector. */
  congregations: { id: string; name: string }[];
  onClose: () => void;
  onCreated: (credentials: UserCredentials) => void;
}

const EMPTY_USER: NewUserPayload = {
  firstName: '', middleName: '', lastName: '', secondLastName: '', phone: '', gender: undefined, role: 'user',
};

export function CreateUserModal({ congregations, onClose, onCreated }: CreateUserModalProps) {
  const [congregationId, setCongregationId] = useState(congregations.length === 1 ? congregations[0].id : '');
  const [user, setUser] = useState(EMPTY_USER);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const textField = (field: 'firstName' | 'middleName' | 'lastName' | 'secondLastName' | 'phone') => ({
    id: `new-user-${field}`,
    value: user[field] ?? '',
    onChange: (event: { target: { value: string } }) => setUser((current) => ({ ...current, [field]: event.target.value })),
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      onCreated(await createUser(congregationId, user));
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : ERROR_MESSAGES.createUser);
      setSaving(false);
    }
  }

  return (
    <Modal title="Nuevo usuario" isOpen onClose={onClose}>
      <form className="modal-body form-grid" onSubmit={handleSubmit}>
        {congregations.length > 1 ? (
          <div className="full-span">
            <Select
              id="new-user-congregation"
              label="Congregación *"
              required
              value={congregationId}
              onChange={(event) => setCongregationId(event.target.value)}
              options={[
                { label: 'Elige una congregación', value: '' },
                ...congregations.map(({ id, name }) => ({ label: name, value: id })),
              ]}
            />
          </div>
        ) : null}
        <Input label="Nombre *" required maxLength={60} {...textField('firstName')} />
        <Input label="Segundo nombre" maxLength={60} {...textField('middleName')} />
        <Input label="Apellido paterno *" required maxLength={60} {...textField('lastName')} />
        <Input label="Apellido materno" maxLength={60} {...textField('secondLastName')} />
        <Input label="Teléfono" type="tel" maxLength={30} {...textField('phone')} />
        <Select
          id="new-user-gender"
          label="Género"
          value={user.gender ?? ''}
          onChange={(event) => setUser((current) => ({ ...current, gender: (event.target.value || undefined) as NewUserPayload['gender'] }))}
          options={[
            { label: 'Sin especificar', value: '' },
            { label: 'Masculino', value: 'masculino' },
            { label: 'Femenino', value: 'femenino' },
          ]}
        />
        <Select
          id="new-user-role"
          label="Rol *"
          value={user.role}
          onChange={(event) => setUser((current) => ({ ...current, role: event.target.value as NewUserPayload['role'] }))}
          options={[
            { label: 'Usuario', value: 'user' },
            { label: 'Supervisor', value: 'supervisor' },
            { label: 'Administrador', value: 'admin' },
          ]}
        />
        <p className="form-note full-span">El correo y la contraseña temporal se generan al guardar.</p>
        {error ? <p className="form-error full-span" role="alert">{error}</p> : null}
        <div className="actions-right full-span">
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Creando…' : 'Crear usuario'}</Button>
        </div>
      </form>
    </Modal>
  );
}
