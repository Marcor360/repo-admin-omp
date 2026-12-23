import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface CredentialsModalProps {
  title: string;
  credentials: { email: string; password: string } | null;
  onClose: () => void;
}

export function CredentialsModal({ title, credentials, onClose }: CredentialsModalProps) {
  if (!credentials) return null;

  const fields = [
    { label: 'Correo electrónico', value: credentials.email },
    { label: 'Contraseña temporal', value: credentials.password },
  ];

  return (
    <Modal title={title} isOpen onClose={onClose}>
      <div className="modal-body form-stack">
        <p className="form-note">Guarda estos datos y entrégalos a la persona. La contraseña solo se muestra esta vez.</p>
        {fields.map(({ label, value }) => (
          <div key={label} className="credential-field">
            <span className="field-label">{label}</span>
            <div className="credential-value">
              <span>{value}</span>
              <button type="button" aria-label={`Copiar ${label.toLowerCase()}`} onClick={() => void navigator.clipboard.writeText(value)}>
                Copiar
              </button>
            </div>
          </div>
        ))}
        <div className="actions-right">
          <Button type="button" onClick={onClose}>Ya los guardé</Button>
        </div>
      </div>
    </Modal>
  );
}
