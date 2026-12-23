import { FieldValue } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { findLeader, planLeadershipUpdates, type UserProfile } from '../leadership';

const COORDINATOR = { position: 'coordinador', label: 'Coordinador' };
const CLEANING = { position: 'encargado', department: 'limpieza', label: 'Encargado de Limpieza' };

const user = (id: string, data: UserProfile['data'] = {}): UserProfile => ({ id, data: { role: 'user', isActive: true, ...data } });

describe('planLeadershipUpdates', () => {
  it('asigna el cargo como principal, con rol admin y privilegio de anciano, y conserva las demás funciones', () => {
    const ana = user('ana', { servicePosition: 'encargado', serviceDepartment: 'limpieza', serviceAssignments: [CLEANING] });

    expect(planLeadershipUpdates([ana, user('leo')], { coordinador: 'ana' })).toEqual([{
      id: 'ana',
      update: {
        servicePosition: 'coordinador',
        serviceDepartment: FieldValue.delete(),
        department: 'Coordinador',
        serviceAssignments: [COORDINATOR, CLEANING],
        serviceAssignmentKeys: ['coordinador:', 'encargado:limpieza'],
        role: 'admin',
        permissions: FieldValue.delete(),
        'privileges.isElder': true,
        'privileges.isMinisterialServant': false,
        isElder: true,
        isMinisterialServant: false,
      },
    }]);
  });

  it('convierte la cuenta del sistema en la de una persona, aunque ya tuviera el cargo', () => {
    const system = user('admin', { role: 'admin', isSystemUser: true, servicePosition: 'coordinador', serviceAssignments: [COORDINATOR] });

    const [{ update }] = planLeadershipUpdates([system], { coordinador: 'admin' });

    expect(update).toMatchObject({ isSystemUser: false, servicePosition: 'coordinador', role: 'admin' });
  });

  it('retira el cargo a quien lo tenía sin tocar su rol', () => {
    const ana = user('ana', { role: 'admin', servicePosition: 'coordinador', serviceAssignments: [COORDINATOR, CLEANING] });

    const updates = planLeadershipUpdates([ana, user('leo')], { coordinador: 'leo' });

    expect(updates.map(({ id }) => id)).toEqual(['ana', 'leo']);
    expect(updates[0].update).toEqual({
      servicePosition: 'encargado',
      serviceDepartment: 'limpieza',
      department: 'Encargado de Limpieza',
      serviceAssignments: [CLEANING],
      serviceAssignmentKeys: ['encargado:limpieza'],
    });
  });

  it('deja vacante el cargo de un perfil antiguo sin serviceAssignments', () => {
    const ana = user('ana', { role: 'admin', servicePosition: 'secretario', department: 'Secretario' });

    const [{ update }] = planLeadershipUpdates([ana], { secretario: null });

    expect(update.servicePosition).toEqual(FieldValue.delete());
    expect(update.serviceAssignments).toEqual(FieldValue.delete());
  });

  it('retira el cargo también a un titular inactivo, pero no se lo asigna', () => {
    const ana = user('ana', { role: 'admin', isActive: false, servicePosition: 'coordinador' });

    expect(planLeadershipUpdates([ana, user('leo')], { coordinador: 'leo' }).map(({ id }) => id)).toEqual(['ana', 'leo']);
    expect(() => planLeadershipUpdates([ana], { coordinador: 'ana' })).toThrow('usuario activo');
  });

  it('intercambia los dos cargos en una sola operación', () => {
    const ana = user('ana', { role: 'admin', servicePosition: 'coordinador' });
    const leo = user('leo', { role: 'admin', servicePosition: 'secretario' });

    const updates = planLeadershipUpdates([ana, leo], { coordinador: 'leo', secretario: 'ana' });

    expect(updates.map(({ id, update }) => [id, update.serviceAssignmentKeys])).toEqual([
      ['ana', ['secretario:']],
      ['leo', ['coordinador:']],
    ]);
  });

  it('no escribe nada si el cargo ya es de esa persona o no se envía', () => {
    const ana = user('ana', { role: 'admin', servicePosition: 'coordinador' });

    expect(planLeadershipUpdates([ana], { coordinador: 'ana' })).toEqual([]);
    expect(planLeadershipUpdates([ana], {})).toEqual([]);
  });

  it('rechaza los dos cargos en la misma persona y a quien no es usuario activo', () => {
    const ana = user('ana', { role: 'admin', servicePosition: 'secretario' });

    expect(() => planLeadershipUpdates([ana], { coordinador: 'ana' })).toThrow('a la vez');
    expect(() => planLeadershipUpdates([ana], { coordinador: 'otro' })).toThrow('usuario activo');
  });
});

describe('findLeader', () => {
  it('encuentra el cargo aunque no sea la función principal', () => {
    const ana = user('ana', { servicePosition: 'encargado', serviceDepartment: 'limpieza', serviceAssignments: [CLEANING, COORDINATOR] });

    expect(findLeader([user('leo'), ana], 'coordinador')?.id).toBe('ana');
    expect(findLeader([ana], 'secretario')).toBeUndefined();
  });
});
