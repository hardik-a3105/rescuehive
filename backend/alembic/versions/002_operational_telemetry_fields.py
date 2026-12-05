"""Add operational telemetry fields to missions and robots

Revision ID: 002_operational_telemetry
Revises: 001_phase4a_vision
Create Date: 2026-12-04 22:10:00.000000

"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = '002_operational_telemetry'
down_revision = '001_phase4a_vision'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('missions', sa.Column('last_resumed_at', sa.DateTime(timezone=True), nullable=True))
    op.add_column('missions', sa.Column('target_area', sa.Float(), server_default='100.0', nullable=True))

    op.add_column('robots', sa.Column('robot_type', sa.String(length=50), server_default='UGV', nullable=True))
    op.add_column('robots', sa.Column('explored_area', sa.Float(), server_default='0.0', nullable=True))
    op.add_column('robots', sa.Column('signal_strength', sa.Float(), nullable=True))
    op.add_column('robots', sa.Column('speed', sa.Float(), nullable=True))
    op.add_column('robots', sa.Column('temperature', sa.Float(), nullable=True))


def downgrade():
    op.drop_column('robots', 'temperature')
    op.drop_column('robots', 'speed')
    op.drop_column('robots', 'signal_strength')
    op.drop_column('robots', 'explored_area')
    op.drop_column('robots', 'robot_type')

    op.drop_column('missions', 'target_area')
    op.drop_column('missions', 'last_resumed_at')
