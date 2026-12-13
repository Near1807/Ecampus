package be.ecampus.ecampusbackend.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import be.ecampus.ecampusbackend.dto.UserDtos.ChangePasswordRequest;
import be.ecampus.ecampusbackend.dto.UserDtos.CreateUserRequest;
import be.ecampus.ecampusbackend.dto.UserDtos.RegisterRequest;
import be.ecampus.ecampusbackend.dto.UserDtos.UserResponse;
import be.ecampus.ecampusbackend.exception.ApiException;
import be.ecampus.ecampusbackend.model.User;
import be.ecampus.ecampusbackend.common.UserRole;
import be.ecampus.ecampusbackend.common.UserStatus;
import be.ecampus.ecampusbackend.repository.UserRepository;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private Authentication authentication;

    @InjectMocks
    private UserService userService;

    // ------------------------------------------------------------------ helpers

    private static int counter = 0;

    /** A user with a real id and a unique mail, as if loaded from the database. */
    private static User user(UserRole role) {
        User user = new User("First", "Last", "user" + (counter++) + "@test.com", "stored-hash");
        user.setRole(role);
        user.setStatus(UserStatus.ACTIF);
        ReflectionTestUtils.setField(user, "id", UUID.randomUUID());
        return user;
    }

    private void loggedInAs(User user) {
        when(authentication.isAuthenticated()).thenReturn(true);
        when(authentication.getName()).thenReturn(user.getMail());
        when(userRepository.findByMailIgnoreCase(user.getMail())).thenReturn(Optional.of(user));
    }

    private void existsInDatabase(User user) {
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
    }

    private void saveReturnsItsArgument() {
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    private static void assertApiError(HttpStatus expected, Executable call) {
        ApiException exception = assertThrows(ApiException.class, call);
        assertEquals(expected, exception.getStatus());
    }

    private static CreateUserRequest createRequest(UserRole role) {
        return new CreateUserRequest("Alice", "Martin", "alice@test.com", "Password123", role);
    }

    // ------------------------------------------------------------------ current user

    @Test
    void rejectsAMissingAuthentication() {
        assertApiError(HttpStatus.UNAUTHORIZED, () -> userService.currentUser(null));
    }

    @Test
    void rejectsAnUnknownUser() {
        when(authentication.isAuthenticated()).thenReturn(true);
        when(authentication.getName()).thenReturn("ghost@test.com");
        when(userRepository.findByMailIgnoreCase("ghost@test.com")).thenReturn(Optional.empty());

        assertApiError(HttpStatus.UNAUTHORIZED, () -> userService.currentUser(authentication));
    }

    @Test
    void rejectsABlockedUser() {
        User blocked = user(UserRole.USER);
        blocked.setStatus(UserStatus.BLOQUE);
        loggedInAs(blocked);

        assertApiError(HttpStatus.FORBIDDEN, () -> userService.currentUser(authentication));
    }

    // ------------------------------------------------------------------ registration

    @Test
    void registerCreatesAnActiveUserWithoutCreator() {
        when(userRepository.existsByMailIgnoreCase("ada@test.com")).thenReturn(false);
        when(passwordEncoder.encode("Password123")).thenReturn("encoded");
        saveReturnsItsArgument();

        UserResponse response = userService.register(
                new RegisterRequest(" Ada ", " Lovelace ", "  Ada@Test.COM ", "Password123"));

        ArgumentCaptor<User> saved = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(saved.capture());
        User user = saved.getValue();

        assertEquals("ada@test.com", user.getMail());          // trimmed + lowercase
        assertEquals("Ada", user.getFirstname());
        assertEquals("encoded", user.getPasswordHash());        // never the raw password
        assertEquals(UserRole.USER, user.getRole());
        assertEquals(UserStatus.ACTIF, user.getStatus());
        assertTrue(user.isTwoFactorEnabled());                  // 2FA on by default
        assertTrue(response.twoFactorEnabled());
        assertNull(user.getCreatedBy());
        assertNull(response.createdById());
    }

    @Test
    void registerRejectsAnExistingMail() {
        when(userRepository.existsByMailIgnoreCase("ada@test.com")).thenReturn(true);

        assertApiError(HttpStatus.CONFLICT, () -> userService.register(
                new RegisterRequest("Ada", "Lovelace", "ADA@test.com", "Password123")));
        verify(userRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ creation by an admin

    @Test
    void adminCreatesAUserAndIsRecordedAsCreator() {
        User admin = user(UserRole.ADMIN);
        loggedInAs(admin);
        when(passwordEncoder.encode(any())).thenReturn("encoded");
        saveReturnsItsArgument();

        UserResponse response = userService.createByAdmin(authentication, createRequest(null));

        assertEquals(UserRole.USER, response.role());
        assertEquals(admin.getId(), response.createdById());
        assertTrue(response.twoFactorEnabled());                // 2FA on by default
    }

    @Test
    void adminCannotCreateAnAdmin() {
        loggedInAs(user(UserRole.ADMIN));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.createByAdmin(authentication, createRequest(UserRole.ADMIN)));
        verify(userRepository, never()).save(any());
    }

    @Test
    void adminCannotCreateASuperadmin() {
        loggedInAs(user(UserRole.ADMIN));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.createByAdmin(authentication, createRequest(UserRole.SUPERADMIN)));
        verify(userRepository, never()).save(any());
    }

    @Test
    void superadminCreatesAnAdmin() {
        User superadmin = user(UserRole.SUPERADMIN);
        loggedInAs(superadmin);
        when(passwordEncoder.encode(any())).thenReturn("encoded");
        saveReturnsItsArgument();

        UserResponse response = userService.createByAdmin(authentication, createRequest(UserRole.ADMIN));

        assertEquals(UserRole.ADMIN, response.role());
        assertEquals(superadmin.getId(), response.createdById());
    }

    @Test
    void regularUserCannotCreateAccounts() {
        loggedInAs(user(UserRole.USER));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.createByAdmin(authentication, createRequest(UserRole.USER)));
        verify(userRepository, never()).save(any());
    }

    // ------------------------------------------------------------------ reading

    @Test
    void userReadsOwnAccount() {
        User me = user(UserRole.USER);
        loggedInAs(me);
        existsInDatabase(me);

        assertEquals(me.getId(), userService.getById(authentication, me.getId()).id());
    }

    @Test
    void userCannotReadAnotherAccount() {
        loggedInAs(user(UserRole.USER));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.getById(authentication, UUID.randomUUID()));
    }

    @Test
    void adminReadsAnyAccount() {
        User other = user(UserRole.USER);
        loggedInAs(user(UserRole.ADMIN));
        existsInDatabase(other);

        assertEquals(other.getId(), userService.getById(authentication, other.getId()).id());
    }

    @Test
    void returns404ForAnUnknownAccount() {
        UUID id = UUID.randomUUID();
        loggedInAs(user(UserRole.ADMIN));
        when(userRepository.findById(id)).thenReturn(Optional.empty());

        assertApiError(HttpStatus.NOT_FOUND, () -> userService.getById(authentication, id));
    }

    @Test
    void regularUserCannotListAccounts() {
        loggedInAs(user(UserRole.USER));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.search(authentication, null, null, null, null));
    }

    // ------------------------------------------------------------------ role

    @Test
    void superadminChangesSomeoneElsesRole() {
        User target = user(UserRole.USER);
        loggedInAs(user(UserRole.SUPERADMIN));
        existsInDatabase(target);

        UserResponse response = userService.updateRole(authentication, target.getId(), UserRole.ADMIN);

        assertEquals(UserRole.ADMIN, response.role());
    }

    @Test
    void adminPromotesAUserToAdmin() {
        User target = user(UserRole.USER);
        loggedInAs(user(UserRole.ADMIN));
        existsInDatabase(target);

        UserResponse response = userService.updateRole(authentication, target.getId(), UserRole.ADMIN);

        assertEquals(UserRole.ADMIN, response.role());
    }

    @Test
    void adminCannotDemoteAnAdmin() {
        User target = user(UserRole.ADMIN);
        loggedInAs(user(UserRole.ADMIN));
        existsInDatabase(target);

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.updateRole(authentication, target.getId(), UserRole.USER));
        assertEquals(UserRole.ADMIN, target.getRole());
    }

    @Test
    void superadminDemotesAnAdmin() {
        User target = user(UserRole.ADMIN);
        loggedInAs(user(UserRole.SUPERADMIN));
        existsInDatabase(target);

        UserResponse response = userService.updateRole(authentication, target.getId(), UserRole.USER);

        assertEquals(UserRole.USER, response.role());
    }

    @Test
    void nobodyCanGrantSuperadmin() {
        User target = user(UserRole.ADMIN);
        loggedInAs(user(UserRole.SUPERADMIN));
        existsInDatabase(target);

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.updateRole(authentication, target.getId(), UserRole.SUPERADMIN));
        assertEquals(UserRole.ADMIN, target.getRole());
    }

    @Test
    void cannotChangeTheRoleOfASuperadmin() {
        User target = user(UserRole.SUPERADMIN);
        loggedInAs(user(UserRole.SUPERADMIN));
        existsInDatabase(target);

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.updateRole(authentication, target.getId(), UserRole.ADMIN));
        assertEquals(UserRole.SUPERADMIN, target.getRole());
    }

    @Test
    void userCannotChangeARole() {
        loggedInAs(user(UserRole.USER));

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.updateRole(authentication, UUID.randomUUID(), UserRole.ADMIN));
    }

    @Test
    void superadminCannotChangeOwnRole() {
        User superadmin = user(UserRole.SUPERADMIN);
        loggedInAs(superadmin);
        existsInDatabase(superadmin);

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.updateRole(authentication, superadmin.getId(), UserRole.USER));
        assertEquals(UserRole.SUPERADMIN, superadmin.getRole());
    }

    // ------------------------------------------------------------------ status

    @Test
    void adminBlocksAUser() {
        User target = user(UserRole.USER);
        loggedInAs(user(UserRole.ADMIN));
        existsInDatabase(target);

        UserResponse response = userService.updateStatus(authentication, target.getId(), UserStatus.BLOQUE);

        assertEquals(UserStatus.BLOQUE, response.status());
    }

    @Test
    void adminCannotBlockAnotherAdmin() {
        User target = user(UserRole.ADMIN);
        loggedInAs(user(UserRole.ADMIN));
        existsInDatabase(target);

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.updateStatus(authentication, target.getId(), UserStatus.BLOQUE));
        assertEquals(UserStatus.ACTIF, target.getStatus());
    }

    @Test
    void superadminBlocksAnAdmin() {
        User target = user(UserRole.ADMIN);
        loggedInAs(user(UserRole.SUPERADMIN));
        existsInDatabase(target);

        UserResponse response = userService.updateStatus(authentication, target.getId(), UserStatus.BLOQUE);

        assertEquals(UserStatus.BLOQUE, response.status());
    }

    @Test
    void nobodyChangesOwnStatus() {
        User superadmin = user(UserRole.SUPERADMIN);
        loggedInAs(superadmin);
        existsInDatabase(superadmin);

        assertApiError(HttpStatus.FORBIDDEN,
                () -> userService.updateStatus(authentication, superadmin.getId(), UserStatus.BLOQUE));
        assertEquals(UserStatus.ACTIF, superadmin.getStatus());
    }

    // ------------------------------------------------------------------ password

    @Test
    void changesPasswordWhenTheCurrentOneIsCorrect() {
        User me = user(UserRole.USER);
        loggedInAs(me);
        when(passwordEncoder.matches("OldPassword1", "stored-hash")).thenReturn(true);
        when(passwordEncoder.matches("NewPassword1", "stored-hash")).thenReturn(false);
        when(passwordEncoder.encode("NewPassword1")).thenReturn("new-hash");

        userService.changePassword(authentication, new ChangePasswordRequest("OldPassword1", "NewPassword1"));

        assertEquals("new-hash", me.getPasswordHash());
    }

    @Test
    void rejectsAWrongCurrentPassword() {
        User me = user(UserRole.USER);
        loggedInAs(me);
        when(passwordEncoder.matches("Wrong", "stored-hash")).thenReturn(false);

        assertApiError(HttpStatus.BAD_REQUEST, () -> userService.changePassword(
                authentication, new ChangePasswordRequest("Wrong", "NewPassword1")));
        assertEquals("stored-hash", me.getPasswordHash());
    }

    @Test
    void rejectsANewPasswordEqualToTheCurrentOne() {
        User me = user(UserRole.USER);
        loggedInAs(me);
        when(passwordEncoder.matches("SamePassword1", "stored-hash")).thenReturn(true);

        assertApiError(HttpStatus.BAD_REQUEST, () -> userService.changePassword(
                authentication, new ChangePasswordRequest("SamePassword1", "SamePassword1")));
        assertEquals("stored-hash", me.getPasswordHash());
    }

    // ------------------------------------------------------------------ helpers of the service

    @Test
    void likePatternEscapesWildcards() {
        assertEquals("%", UserService.toLikePattern(null));
        assertEquals("%", UserService.toLikePattern("   "));
        assertEquals("%ada%", UserService.toLikePattern(" ADA "));
        assertEquals("%50\\%\\_x\\\\%", UserService.toLikePattern("50%_x\\"));
    }

    @Test
    void mailIsNormalized() {
        assertEquals("ada@test.com", UserService.normalizeMail("  Ada@Test.COM "));
    }
}
