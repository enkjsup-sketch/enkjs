import React from 'react';
import { ArrowUpRight, UserPlus } from 'lucide-react';
import type { RegistrationData } from '../types';

interface MembersShowcaseProps {
  registrations: RegistrationData[];
  onJoinClick: () => void;
}

const CARD_TINTS = ['#f3e8ff', '#e8effc', '#fef3c7', '#dcfce7'];

const MembersShowcase: React.FC<MembersShowcaseProps> = ({ registrations, onJoinClick }) => {
  const displayList = registrations.slice(0, 8);

  return (
    <section className="ms-section">
      <div className="ms-top">
        <div>
          <span className="ms-eyebrow">• OUR COMMUNITY • REGISTERED MEMBERS</span>
          <h2 className="ms-heading">
            Meet the people
            <br />
            <span className="ms-accent">behind the mission.</span>
          </h2>
        </div>
        <div className="ms-top-right">
          <p>
            Every member record is verified, digitally signed, and protected in Supabase for long-term reliability.
          </p>
          <span className="ms-count-pill">• {registrations.length} REGISTERED MEMBERS</span>
        </div>
      </div>

      {displayList.length === 0 ? (
        <div className="ms-empty">
          <p>No members registered yet. Be the first to join the E.N.K.J.S portal.</p>
          <button type="button" className="mf-btn-next" onClick={onJoinClick}>
            <UserPlus size={16} /> Register First Member
          </button>
        </div>
      ) : (
        <div className="ms-cards-row">
          {displayList.map((member, idx) => (
            <article
              key={member.timestamp}
              className={`ms-id-card ${idx % 2 === 0 ? 'tilt-l' : 'tilt-r'}`}
            >
              <div className="ms-lanyard-pin" />
              <div className="ms-card-meta">
                <span>MEMBER • E.N.K.J.S</span>
                <span>#{String(idx + 1).padStart(2, '0')}</span>
              </div>
              <div
                className="ms-avatar-box"
                style={{ backgroundColor: CARD_TINTS[idx % CARD_TINTS.length] }}
              >
                {member.photo ? (
                  <img src={member.photo} alt={member.fullName} />
                ) : (
                  <div className="ms-initials">
                    {member.fullName
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                )}
              </div>
              <h3 className="ms-name">{member.fullName}</h3>
              <p className="ms-role">
                {member.postName || 'Post Assigned by Admin'}
              </p>
              <p style={{ fontSize: 11, color: '#7e7d78', margin: '0 0 10px' }}>
                🔒 KYC Documents Blocked (Admin Only)
              </p>
              <div className="ms-card-foot">
                <span className={`ms-status-tag ${member.restorationFees === 'done' ? 'paid' : ''}`}>
                  {member.restorationFees === 'done' ? 'FEES PAID' : 'FEES PENDING'}
                </span>
                <span className="ms-circle-arrow">
                  <ArrowUpRight size={13} />
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

export default MembersShowcase;
